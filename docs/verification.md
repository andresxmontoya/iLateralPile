# Verification

## 1. Broms worked example (article, Appendix A)
`tests/test_book_example.py` and the *Verification* tab compare the program with every figure of the example (b = 0.305 m, e = 0.61 m, My = 430 kN·m; clay cu = 47.9 kPa; sand φ = 34°, γ' = 8.64 kN/m³):

| Item | Article | Program |
|---|---|---|
| Clay free, L = 2.44 m: Pult | 59.4 kN | 59.49 |
| Clay free: Mmax | 77 kN·m | 76.96 |
| Clay free, L = 10 m: Pult / Lcrit | 224 kN / 5.8 m | 224.0 / 5.78 |
| Clay fixed: 2.6 m / 10 m / Lcrit | 281 / 419 kN / 7.27 m | 281.5 / 419.2 / 7.26 |
| Sand: Kp | 3.54 | 3.537 |
| Sand free L = 2.44: Pult, f, Mmax | 22.2 kN, 1.259 m, 32.2 kN·m | 22.2, 1.26, 32.19 |
| Sand free, L = 12 m | 153 kN | 152.8 |
| Sand fixed: 3.59 / 6.25 / 12 m | 180 / 251 / 251 kN | 179.8 / 250.6 / 250.6 |

## 2. Internal consistency
* Diagram equilibrium: M(0) = P·e (+ Mt) for free-head cases; Mt equivalent to extra eccentricity.
* Pult is non-decreasing with L for every soil/head combination.
* FE beam vs Hetényi / Matlock–Reese closed forms and the rigid-pile limit; equilibrium and superposition.
* Pipe Mp = 430 kN·m check; RC P–M vs numerical integration; ASCE 7 combinations.

## 3. Python ↔ JavaScript parity
`tools/make_fixtures.py` writes 216 ultimate-capacity cases plus FE, section and full-analysis cases; `web/tests/core.test.js` requires agreement. CI regenerates the fixtures and fails on any difference.

## 4. Errata found in the article
* A.1.1.2: "P/2.53" should read **P/263** (the quadratic then gives 59.4 kN).
* Cohesionless example: My/(b⁴γKp) = **1625**, not 1926.
* The restrained (fixed-head, e = 0) chart reading of ~300 kN corresponds to **286 kN** when computed.
* Broms' fixed-head formulas ignore e (documented limitation, not an error).

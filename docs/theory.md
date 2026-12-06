# Theory (Broms 1964a, 1964b, 1965)

Notation: b = pile width/diameter, L = embedded length, e = load height above ground, My = yield (plastic) moment of the section, Mt = applied head moment (acts as extra eccentricity Mt/P), f = depth to zero shear, g = depth below f to the point of rotation / hinge zone. SI internally (kN, m, kPa).

## Cohesive soil (cu)
Ultimate reaction q = 9·cu·b below depth 1.5b, zero above. With x = Pult/(cu b²), mt = My/(cu b³), Λ = L/b − 1.5, ε = e/b + 1.5:

* **Free head, short**: x²/36 + (ε + 0.5Λ)x + mt − 2.25Λ² = 0 (positive root; Mt enters as extra eccentricity)
* **Free head, long** (hinge forms at depth 1.5b + f): x²/18 + εx + mt − m = 0 with m = My/(cu b³)
* **Fixed head**: short P = 9·cu·b·(L − 1.5b); intermediate x²/36 + (1.5 + 0.5Λ)x − (m⁻ + 2.25Λ²) = 0; long x²/18 + 1.5x − (m⁺ + m⁻) = 0

## Cohesionless soil (γ', φ)
Ultimate reaction p = 3·Kp·γ'·b·z, Kp = tan²(45° + φ/2). With K = γ' b Kp:

* **Free head, short**: P = (0.5γ'bKp L³ − Mt)/(e + L)
* **Free head, long**: P·e + C·P·√(P/K) + Mt = My, with f = √(2/3)·√(P/K) = 0.8165·√(P/K) and C = (2/3)·√(2/3) = 0.544 (solved by bisection; the function is monotonic in P)
* **Fixed head**: short P = 1.5·K·L²; intermediate P = My⁻/L + 0.5·K·L²; long P·e + C·P√(P/K) = My⁺ + My⁻

Pult is the minimum over the valid mechanisms (a mechanism is valid when its geometry fits in L: g ≥ 0, Q ≥ 0, f ≤ L). The critical length where capacity stops growing is reported as `Lcrit`.

## Diagrams at Pult
The Broms reaction is piecewise (rectangular in clay; linear in sand). Shear is V(z) = P − ∫p dz, moment is the integral of V, closed with M(L) = 0 (free head) or the plastic moment at the top (long modes). For cohesionless long piles the diagrams end at depth f because Broms defines no reaction below it.

## Service response
Euler–Bernoulli beam on Winkler springs solved by finite elements (Hermite cubic): constant kh·b in clay, kh = nh·z in sand. The system is linear, so unit load and unit moment solutions are superposed. Checked against Hetényi (long pile, constant k), Matlock–Reese (linear k, T = (EI/nh)^{1/5}, Zmax = 2.435, 1.623 coefficients) and the rigid-pile limit.

## Section strength
* **Steel pipe**: AISC 360-22 Table B4.1b and F8 (compact: Mn = Fy·Z; noncompact/slender per F8-2, F8-3), axial interaction per H1.1.
* **RC circular shaft**: ACI 318-19 strain compatibility (β1, εcu = 0.003, 0.85f'c block), φ 0.75 (spiral) → 0.90 by net tensile strain; EIeff = factor·Ec·Ig.

## Sign convention of the head moment (service analysis)
The engine's unit-moment solution has a positive moment opposing the shear P. The app enters the concomitant moment M in the same (overturning) sense as V·e, so the FE head moment is Mt = −M. This keeps the elastic analysis consistent with the equivalent eccentricity e_eq = e + M/V used for capacity (a positive M increases deflection and bending moment).

## Calculation report
The *Checks & report* tab (and the printed PDF) is a full calculation memo: inputs, load model, section strength (AISC F8/H1 or ACI strain compatibility), every Broms mode with symbolic equation, numeric substitution and result, ASD/LRFD checks, Winkler service response, figures and benchmark verification. Equations are typeset with KaTeX (bundled in `web/vendor/katex`, works offline).


## Nonlinear p–y analysis

Same Hermite-cubic beam as the service analysis, but each soil node carries the secant stiffness k_s = p(y)/y of its p–y curve; the system is solved repeatedly (k_s damped by the geometric mean between iterations) until the deflections change by less than 1e-6 of the maximum.

* **Soft clay (Matlock 1970):** p_u = min[(3 + γ'z/c_u + Jz/b)·c_u·b, 9·c_u·b]; y50 = 2.5·ε50·b; static p/p_u = 0.5(y/y50)^(1/3), plateau at y ≥ 8·y50. Cyclic: 0.72·p_u at 3·y50, reduced linearly with depth above z_r = 6b/(γ'b/c_u + J) for y ≥ 15·y50.
* **Sand (Reese, Cox & Koop 1974; O'Neill & Murchison 1983; API RP 2A):** p = A·p_u·tanh(k·z·y / (A·p_u)), A = max(3 − 0.8z/b, 0.9) static, 0.9 cyclic; p_u = min(p_us, p_ud) (wedge and flow-around failure).
* The initial slope of the clay cube-root curve is infinite; the secant is capped at y0 = 0.01·y50.
* The load–deflection response is built with 40 load steps (previous secant stiffness as starting point) and stops at structural yield (M_max ≥ M_y) or at non-convergence (plunging).
* Max p/p_u is reported below one diameter only; near the surface the wedge zone is always fully mobilised.

Reference implementation: `src/ilateralpile/py_curves.py`; JavaScript port: `pySolve`, `pyLoadCurve` in `web/js/core.js`; parity fixtures: `tests/fixtures/parity.json` (key `py`).

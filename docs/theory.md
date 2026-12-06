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

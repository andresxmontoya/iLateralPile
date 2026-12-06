# iLateralPile

**Broms method for single piles and drilled shafts under lateral load — interactive, with U.S. design checks.**

*[Leer en español](README.es.md)*

iLateralPile implements the ultimate lateral resistance method of Broms (1964a, 1964b, 1965) for free-head and fixed-head piles in cohesive and cohesionless soil, and wraps it in a web application in which **every chart is recomputed live when any parameter changes**. It adds the checks a geotechnical/structural review expects in U.S. practice: ASD and LRFD lateral capacity, section flexure (AISC 360-22 steel pipe, ACI 318-19 circular RC shaft), ASCE 7-22 load combinations, and an elastic (Winkler) service-deflection estimate.

![Design charts](docs/screenshot-design-charts.png)

## Quick start (run it on your computer)

1. Download the repository: **Code → Download ZIP** on GitHub, then unzip (or `git clone https://github.com/andresxmontoya/iLateralPile.git`).
2. Open the folder `web` and double-click **`iLateralPile.html`** — it opens in your browser. No installation, no internet needed.

Keep the whole `web` folder together (the `vendor` folder holds the equation fonts).

![Calculation report](docs/screenshot-report.png)

## What it does

| Area | Content |
|---|---|
| Ultimate capacity | Short / intermediate / long (plastic-hinge) failure modes, free and fixed head, clay (9·cu·b) and sand (3·Kp·γ'·b·z), governing mode = lowest valid mechanism |
| Design charts | Figs. A.3, A.4, A.8 and a derived short-pile sand chart, redrawn from the equations; the current design is plotted on them |
| Capacity vs length | Free vs fixed, per-mode curves, required Pa·FS and Pu/φR lines, sensitivity sweeps (e, My, soil strength) |
| Ultimate diagrams | Pile elevation, soil reaction p, shear V and moment M at Pult |
| Service response | Beam on elastic foundation (finite elements): y, M, V profiles and head load–deflection, with limit at Pult/2 |
| Optional service / p–y section | Broms needs only cu (clay) or γ', φ (sand). kh/nh and the p–y parameters live in an optional section that can be switched off; every value has an "i" icon with reference ranges |
| Nonlinear p–y | Matlock (soft clay, static/cyclic) and Reese/API (sand) curves; secant-spring iteration; load–deflection to structural yield; side-by-side with the linear springs and with Broms; secant kh/nh actually delivered vs entered |
| Sections | Steel pipe (AISC 360-22 F8, H1), circular RC (ACI 318-19 P–M, φ), or user My/EI |
| Loads | Only the governing result of the structural analysis: maximum shear V with its concomitant head moment M (service/ASD and factored/LRFD); M enters as equivalent eccentricity e + M/V |
| Output | KPI header, check table, detailed calculation report with typeset equations (printable, Letter), table view of every chart |
| Language / units | English and Spanish; U.S. customary and SI (engine works in SI internally) |

## Run it

Web app — no build step, no dependencies; works from `file://`:

```bash
open web/iLateralPile.html            # or: python -m http.server --directory web   # http://localhost:8000/iLateralPile.html
```

Python reference implementation and CLI:

```bash
pip install -e .
ilateralpile example --units US > case.json
ilateralpile run case.json
pytest -q                       # 30 tests, including the full Broms worked example
node --test web/tests/core.test.js   # 11 tests, including parity with Python on 216 cases
```

The same equations exist twice (Python in `src/ilateralpile`, JavaScript in `web/js/core.js`). `tools/make_fixtures.py` generates `tests/fixtures/parity.json`, and CI fails if the two implementations disagree or the fixtures are stale.

## Validation

All numbers of the worked example in the reference article (305-mm pipe, e = 0.61 m, My = 430 kN·m, cu = 47.9 kPa, φ = 34°, γ' = 8.64 kN/m³) are reproduced within 1 %: 59.4, 77, 224, 5.8 m, 281, 419, 7.27 m, 22.2, 1.259, 32.2, 153, 180, 251. The *Verification* tab of the app recomputes them live. The beam model is checked against Hetényi and Matlock–Reese closed forms. See [docs/verification.md](docs/verification.md) (including errata found in the article).

## Standards and references

AISC 360-22, ACI 318-19, ASCE 7-22, AASHTO LRFD Art. 10.5 / 10.7.2.4, FHWA GEC-9 (FHWA-HIF-18-031), FHWA GEC-10 (FHWA-NHI-18-024), NAVFAC DM 7.02, ASTM A252 / A53 / A500 / A1085. Details and how each is used: [docs/standards.md](docs/standards.md). Equations: [docs/theory.md](docs/theory.md).

## Limitations — read before using on a project

* Broms is a **preliminary-design** method. Final design of laterally loaded foundations should use p–y analysis (e.g. LPILE) per FHWA GEC-10 / AASHTO LRFD 10.7.
* The p–y analysis (Matlock, Reese/API) assumes constant EI (no cracking or plastic hinge), homogeneous soil, no stiff-clay curves and no group effects; it is implemented in Python (`ilateralpile.py_solve`) and JavaScript with parity tests, but it is not a substitute for LPILE on a real project.
* Service deflections use a linear subgrade reaction (kh constant in clay, kh = nh·z in sand) and are meaningful only well below Pult (the app warns above Pult/2).
* Broms' fixed-head formulas ignore load eccentricity e. Long cohesionless pile diagrams are defined only down to depth f.
* FS (2.5), φR (0.60), φb (0.90), Ωb (1.67) and the Terzaghi nh values are **illustrative defaults**; the engineer of record sets them. Group effects, battered piles, scour, liquefaction and axial–lateral interaction are not covered.

## Layout

```
src/ilateralpile/   Python reference (broms, beam, sections, loads, design, cli)
web/                Static web app (iLateralPile.html, js/core.js + chart.js + app.js)
tests/, web/tests/  pytest and node:test suites; tests/fixtures/parity.json
tools/              Fixture generator
docs/               Theory, verification, standards
```

## Reference

Broms, B. B. (1964a). *Lateral resistance of piles in cohesive soils.* ASCE JSMFD 90(SM2). Broms, B. B. (1964b). *Lateral resistance of piles in cohesionless soils.* ASCE JSMFD 90(SM3). Broms, B. B. (1965). *Design of laterally loaded piles.* ASCE JSMFD 91(SM3).

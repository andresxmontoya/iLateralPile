"""Generate tests/fixtures/parity.json from the Python reference implementation.

The JavaScript core (web/js/core.js) must reproduce these values. Re-run after
any change to the Python equations:  python tools/make_fixtures.py
"""
import json
import pathlib

from ilateralpile import beam, broms, py_curves, sections
from ilateralpile.design import analyze

OUT = pathlib.Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "parity.json"
CLAY = {"type": "cohesive", "cu": 47.9}
SAND = {"type": "cohesionless", "gamma": 8.64, "phi": 34.0}


def main():
    cases = []
    for soil in (CLAY, SAND, {"type": "cohesive", "cu": 120.0},
                 {"type": "cohesionless", "gamma": 10.5, "phi": 29.0}):
        for head in ("free", "fixed"):
            for L in (0.8, 2.44, 4.0, 6.5, 10.0, 18.0):
                for e in (0.0, 0.61, 2.0):
                    for Mt in ((0.0, 25.0) if head == "free" else (0.0,)):
                        pile = {"b": 0.305, "L": L, "e": e, "head": head, "Mt": Mt}
                        u = broms.ultimate_lateral_load(soil, pile, 430.0, 380.0 if head == "fixed" else None)
                        d = broms.diagrams(soil, pile, u, n=40)
                        cases.append({
                            "soil": soil, "pile": pile, "My": 430.0,
                            "My_neg": 380.0 if head == "fixed" else None,
                            "Pult": u.Pult, "mode": u.mode, "f": u.f, "g": u.g,
                            "Mmax": u.Mmax, "Mhead": u.Mhead, "Q": u.Q, "Lcrit": u.Lcrit,
                            "cands": {k: [m.P, m.valid] for k, m in u.candidates.items()},
                            "diag": {"n": len(d["z"]), "Mmin": min(d["M"]), "Mmax": max(d["M"]),
                                     "M0": d["M"][0], "Vmin": min(d["V"]), "z_end": d["z_end"]},
                        })
    fe = []
    for kind, k in (("constant", 25000.0), ("linear", 9000.0)):
        for head in ("free", "fixed"):
            for L, e in ((3.0, 0.5), (9.0, 0.0), (14.0, 1.2)):
                r = beam.service_response(36000.0, L, e, 0.305, kind=kind, k=k, head=head,
                                          P=40.0, Mt=12.0 if head == "free" else 0.0)
                fe.append({"EI": 36000.0, "L": L, "e": e, "b": 0.305, "kind": kind, "k": k,
                           "head": head, "P": 40.0, "Mt": 12.0 if head == "free" else 0.0,
                           "y_ground": r["y_ground"], "y_head": r["y_head"],
                           "theta_ground": r["theta_ground"],
                           "M_absmax": float(abs(r["M"]).max()),
                           "V_top": float(r["V"][0])})
    sec = {
        "pipe": [sections.steel_pipe(D, t, Fy * 6894.757, corrosion=c)
                 for D, t, Fy, c in ((0.305, 0.019, 40.0, 0.0), (0.4064, 0.0095, 45.0, 0.0),
                                     (0.6, 0.008, 50.0, 0.001), (0.9, 0.007, 35.0, 0.0))],
        "rc": [dict(args=a, res=sections.rc_circular(**a)) for a in (
            dict(D=0.9, cover=0.075, d_spiral=0.0127, n_bars=12, d_bar=0.0286, fc=28e3,
                 fy=420e3, P_axial=0.0),
            dict(D=1.2, cover=0.075, d_spiral=0.0127, n_bars=16, d_bar=0.0286, fc=35e3,
                 fy=420e3, P_axial=2500.0),
            dict(D=0.6, cover=0.05, d_spiral=0.01, n_bars=8, d_bar=0.0254, fc=24e3,
                 fy=420e3, P_axial=800.0, spiral=False))],
    }
    full = []
    for soil, stf in ((CLAY, {"kh": 25000.0, "reduction": 0.5}),
                      (SAND, {"nh": 9000.0, "reduction": 1.0})):
        for head in ("free", "fixed"):
            inp = {"soil": soil, "pile": {"b": 0.305, "L": 7.0, "e": 0.61, "head": head},
                   "section": {"kind": "pipe", "D": 0.305, "t": 0.019, "Fy": 276000.0},
                   "stiffness": stf,
                   "design": {"Pa": 45.0, "Pu": 70.0, "FS": 2.5, "phi_R": 0.6, "y_allow": 0.0127}}
            r = analyze(inp)
            full.append({"input": inp, "Pult": r["ultimate"]["Pult"], "mode": r["ultimate"]["mode"],
                         "checks": {c["id"]: [c["demand"], c["capacity"]] for c in r["checks"]},
                         "y_head": r["service"]["y_head"]})
    rcsq = [dict(args=a, res=sections.rc_square(**a)) for a in (
        dict(B=0.6, cover=0.075, d_tie=0.01, n_bars=8, d_bar=0.0254, fc=28e3, fy=420e3, P_axial=0.0),
        dict(B=0.6, cover=0.075, d_tie=0.01, n_bars=8, d_bar=0.0254, fc=28e3, fy=420e3, P_axial=1500.0),
        dict(B=0.45, cover=0.05, d_tie=0.01, n_bars=12, d_bar=0.022, fc=35e3, fy=420e3, P_axial=800.0),
        dict(B=0.4, cover=0.06, d_tie=0.0095, n_bars=4, d_bar=0.025, fc=24e3, fy=420e3, P_axial=300.0, spiral=True))]
    pyc = []
    soils = [("clay static", {"type": "cohesive", "cu": 71.8, "gamma": 8.95, "eps50": 0.01, "J": 0.5, "cyc": False}),
             ("clay cyclic", {"type": "cohesive", "cu": 47.9, "gamma": 8.64, "eps50": 0.02, "J": 0.25, "cyc": True}),
             ("sand static", {"type": "cohesionless", "gamma": 9.5, "phi": 35.0, "knh": 16300.0, "cyc": False}),
             ("sand cyclic", {"type": "cohesionless", "gamma": 8.64, "phi": 32.0, "knh": 6800.0, "cyc": True})]
    for name, soil in soils:
        for head, L, e, b, EI, P, M in (("free", 7.62, 0.9144, 0.9144, 1.4e5, 133.0, 40.0),
                                        ("free", 12.0, 1.5, 0.6, 6.0e4, 60.0, 0.0),
                                        ("fixed", 9.0, 0.5, 0.8, 1.0e5, 150.0, 0.0)):
            r = py_curves.py_solve(EI, L, e, b, soil, head=head, P=P, Mt=-M if head == "free" else 0.0)
            lc = py_curves.py_load_curve(EI, L, e, b, soil, head=head, mr=M / P, My=450.0,
                                         P_max=2.0 * P, steps=20, y_allow=0.0254)
            pyc.append({"name": name, "soil": soil, "head": head, "L": L, "e": e, "b": b, "EI": EI, "P": P, "M": M,
                        "y_head": r["y_head"], "y_ground": r["y_ground"], "M_max": r["M_max"],
                        "ratio_max": r["ratio_max"], "converged": r["converged"], "iters": r["iters"],
                        "p_sum": float(abs(r["p"]).sum()), "k_sec_mid": float(r["k_sec"][len(r["k_sec"]) // 2]),
                        "curve": {"status": lc["status"], "P_struct": lc["P_struct"], "P_defl": lc["P_defl"],
                                  "n": len(lc["P"]), "y_last": lc["y_head"][-1]}})
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps({"ultimate": cases, "fe": fe, "sections": sec, "full": full, "py": pyc, "rcsq": rcsq},
                              default=float))
    print("wrote", OUT, len(cases), "ultimate cases,", len(pyc), "p-y cases")


if __name__ == "__main__":
    main()

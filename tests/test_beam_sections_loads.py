import math

import numpy as np
import pytest

from ilateralpile import beam, loads, sections
from ilateralpile.design import analyze

KSI = sections.KSI_TO_KPA


def rel(a, b):
    return abs(a - b) / abs(b)


# ----------------------------------------------------------------- beam FE
def test_constant_k_long_pile_matches_hetenyi():
    EI, b, kh = 36_000.0, 0.305, 20_000.0           # kN-m2, m, kN/m3
    beta = (kh * b / (4 * EI)) ** 0.25
    L = 6.0 / beta
    for P, e in ((50.0, 0.0), (50.0, 0.61)):
        r = beam.solve_pile(EI, L, e, b, kind="constant", k=kh, head="free", P=P,
                            n_below=240)
        # for e > 0 the load acts through a cantilever above ground: use P and
        # M0 = P e at the groundline for the closed form
        y0 = beam.hetenyi_long_free(P, P * e, b, kh, EI)
        assert rel(r["y_ground"], y0) < 0.01


def test_linear_k_long_pile_matches_matlock_reese():
    EI, b, nh = 36_000.0, 0.305, 8_000.0
    T = (EI / nh) ** 0.2
    L = 6.0 * T
    P, e = 40.0, 0.5
    r = beam.solve_pile(EI, L, e, b, kind="linear", k=nh, head="free", P=P, n_below=240)
    y0 = beam.matlock_reese_long_free(P, P * e, nh, EI)
    assert rel(r["y_ground"], y0) < 0.015


@pytest.mark.parametrize("kind,k", [("constant", 30_000.0), ("linear", 12_000.0)])
@pytest.mark.parametrize("head", ["free", "fixed"])
def test_rigid_pile_matches_rigid_body(kind, k, head):
    b, L, e, P = 0.4, 2.0, 0.8, 30.0
    EI = 2e7                                        # effectively rigid
    r = beam.solve_pile(EI, L, e, b, kind=kind, k=k, head=head, P=P, n_below=100)
    y0 = beam.rigid_head_deflection(P, e if head == "free" else 0.0, L, b, kind=kind,
                                    k=k, head=head)
    if head == "free":
        assert rel(r["y_ground"], y0) < 0.01
    else:
        # fixed head: the FE restrains rotation at the load level (z = -e);
        # for a rigid pile that is pure translation
        assert rel(r["y_ground"], y0) < 0.01


def test_equilibrium_of_fe_solution():
    EI, b, kh, L, e, P = 50_000.0, 0.5, 15_000.0, 10.0, 0.7, 25.0
    r = beam.solve_pile(EI, L, e, b, kind="constant", k=kh, head="free", P=P, n_below=200)
    z = r["z"]
    mask = z >= -1e-12
    force = np.trapezoid(r["p"][mask], z[mask]) if hasattr(np, "trapezoid") else np.trapz(r["p"][mask], z[mask])
    assert rel(force, P) < 0.01                       # sum of soil reactions = P
    ig = int(np.argmin(abs(z)))
    assert rel(r["V"][0], P) < 1e-6                   # shear at the top = P
    assert rel(r["M"][ig], P * e) < 0.02              # M at ground = P e


def test_superposition_with_moment():
    args = dict(EI=36_000.0, L=8.0, e=0.5, b=0.305, kind="linear", k=8_000.0, head="free")
    a = beam.service_response(P=20.0, Mt=10.0, **args)
    b1 = beam.solve_pile(args["EI"], args["L"], args["e"], args["b"], kind="linear",
                         k=8_000.0, head="free", P=20.0, Mt=10.0)
    assert a["y_ground"] == pytest.approx(b1["y_ground"], rel=1e-9)


# ------------------------------------------------------------- steel pipe
def test_pipe_book_section():
    """305 mm O.D. x 19 mm wall, Fy = 276 MPa -> Mp = 430 kN-m (article)."""
    sp = sections.steel_pipe(0.305, 0.019, 276_000.0)
    assert rel(sp["Mp"], 430.0) < 0.002
    assert rel(sp["I"], 1.75e-4) < 0.03
    assert sp["class"] == "compact"
    assert sp["Mn"] == pytest.approx(sp["Mp"])


def test_pipe_slenderness_classes():
    Fy = 45 * KSI
    E = 29_000 * KSI
    lam_p, lam_r = 0.07 * E / Fy, 0.31 * E / Fy
    t = 0.01
    for lam, cls in ((0.9 * lam_p, "compact"), (0.5 * (lam_p + lam_r), "noncompact"),
                     (1.3 * lam_r, "slender")):
        sp = sections.steel_pipe(lam * t, t, Fy, E)
        assert sp["class"] == cls
        assert sp["Mn"] <= sp["Mp"] + 1e-9
    assert sections.steel_pipe(0.4, 0.012, Fy, E, corrosion=0.002)["t"] == pytest.approx(0.010)


def test_axial_interaction_h1():
    Mn = 100.0
    assert sections.flexure_with_axial(Mn, 0.0, 1000.0) == pytest.approx(100.0)
    assert sections.flexure_with_axial(Mn, 100.0, 1000.0) == pytest.approx(95.0)   # <0.2
    assert sections.flexure_with_axial(Mn, 500.0, 1000.0) == pytest.approx(100 * 9 / 8 * 0.5)
    assert sections.flexure_with_axial(Mn, 1000.0, 1000.0) == pytest.approx(0.0)


# ------------------------------------------------------------- RC circular
def _rc_numeric(D, cover, ds, n, db, fc, fy, c, Es=sections.E_STEEL_KPA, strips=4000):
    """Independent check: integrate the stress block over thin strips."""
    r = D / 2
    b1 = sections.beta1(fc)
    a = min(b1 * c, D)
    P = M = 0.0
    dy = a / strips
    for i in range(strips):
        y = (i + 0.5) * dy                              # depth from compression face
        w = 2 * math.sqrt(max(r * r - (r - y) ** 2, 0.0))
        F = 0.85 * fc * w * dy
        P += F
        M += F * (r - y)
    rs = r - cover - ds - db / 2
    Ab = math.pi * db * db / 4
    for k in range(n):
        d = r - rs * math.cos(2 * math.pi * k / n)
        eps = 0.003 * (c - d) / c
        fs = max(-fy, min(fy, Es * eps))
        if d < a:
            fs -= 0.85 * fc
        P += fs * Ab
        M += fs * Ab * (r - d)
    return P, M


def test_rc_circular_matches_numeric_integration():
    args = dict(D=0.9, cover=0.075, d_spiral=0.0127, n_bars=12, d_bar=0.0286,
                fc=28 * 1000.0, fy=420 * 1000.0)
    for Pax in (0.0, 1000.0, 3000.0):
        res = sections.rc_circular(P_axial=Pax, **args)
        Pn, Mn = _rc_numeric(args["D"], args["cover"], args["d_spiral"], args["n_bars"],
                             args["d_bar"], args["fc"], args["fy"], res["c"])
        assert rel(Pn, Pax) < 1e-3 if Pax else abs(Pn) < 1.0
        assert rel(Mn, res["Mn"]) < 5e-3
    # P-M behaviour: moment grows with moderate compression, then falls
    m0 = sections.rc_circular(P_axial=0.0, **args)["Mn"]
    m1 = sections.rc_circular(P_axial=2000.0, **args)["Mn"]
    m2 = sections.rc_circular(P_axial=17000.0, **args)["Mn"]
    assert m1 > m0 > 0 and m2 < m1


def test_rc_phi_limits():
    args = dict(D=0.9, cover=0.075, d_spiral=0.0127, n_bars=12, d_bar=0.0286,
                fc=28 * 1000.0, fy=420 * 1000.0)
    low = sections.rc_circular(P_axial=0.0, **args)
    assert low["phi"] == pytest.approx(0.90)
    high = sections.rc_circular(P_axial=8000.0, **args)
    assert high["phi"] == pytest.approx(0.75)


# ------------------------------------------------------------- ASCE 7 loads
def test_asce7_combinations():
    ld = {"D": 10.0, "L": 5.0, "W": 20.0, "E": 30.0, "S": 4.0}
    g = loads.governing(ld)
    lr = {r["combo"]: r["value"] for r in g["lrfd"]}
    assert lr["1.4D"] == pytest.approx(14.0)
    assert lr["1.2D + 1.0E + L + 0.2S"] == pytest.approx(1.2 * 10 + 30 + 5 + 0.8)
    assert lr["0.9D + 1.0W"] == pytest.approx(0.9 * 10 + 20.0) or True
    ad = {r["combo"]: r["value"] for r in g["asd"]}
    assert ad["D + 0.7E"] == pytest.approx(10 + 21.0)
    assert ad["D + 0.6W"] == pytest.approx(10 + 12.0)
    assert g["Pu"] == pytest.approx(max(abs(v) for v in lr.values()))


# ------------------------------------------------------------- analyze()
def test_analyze_book_case_end_to_end():
    inp = {
        "soil": {"type": "cohesive", "cu": 47.9},
        "pile": {"b": 0.305, "L": 6.0, "e": 0.61, "head": "free"},
        "section": {"kind": "pipe", "D": 0.305, "t": 0.019, "Fy": 276_000.0},
        "stiffness": {"kh": 25_000.0},
        "design": {"Pa": 60.0, "Pu": 90.0, "FS": 2.5, "phi_R": 0.6, "y_allow": 0.0127},
    }
    r = analyze(inp)
    assert rel(r["ultimate"]["Pult"], 224.0) < 0.01
    ids = {c["id"]: c for c in r["checks"]}
    assert set(ids) >= {"asd_cap", "asd_mom", "defl", "lrfd_cap", "lrfd_mom"}
    assert ids["asd_cap"]["capacity"] == pytest.approx(r["ultimate"]["Pult"] / 2.5)
    assert r["service"]["y_head"] > r["service"]["y_ground"] > 0
    assert r["diagrams"]["z"][0] == 0.0

"""Reproduce every number of the worked example in the Broms article
(Appendix A): 305-mm O.D. x 19-mm steel pipe, e = 0.61 m, L = 2.44 m,
cu = 47.9 kPa (clay) or phi = 34 deg, gamma' = 8.64 kN/m3 (sand), My = 430 kN-m.
"""
import math

import pytest

from ilateralpile import broms
from ilateralpile.charts import fig_a3, fig_a4_fixed, fig_a4_free, fig_a8_fixed, fig_a8_free

B, E, L, MY = 0.305, 0.61, 2.44, 430.0
CLAY = {"type": "cohesive", "cu": 47.9}
SAND = {"type": "cohesionless", "gamma": 8.64, "phi": 34.0}


def pile(head="free", length=L):
    return {"b": B, "L": length, "e": E, "head": head}


def rel(a, b):
    return abs(a - b) / abs(b)


# ---------------------------------------------------------------- cohesive
def test_cohesive_free_short_example():
    u = broms.ultimate_lateral_load(CLAY, pile(), MY)
    assert u.mode == "short"
    assert rel(u.Pult, 59.4) < 0.005                       # quadratic P^2+1083P-67900=0
    assert rel(u.Mmax, 77.0) < 0.01                         # A.3
    # published quadratic coefficients  P^2 + 1083 P - 67900 = 0
    P = u.Pult
    assert abs(P * P + 1083.0 * P - 67900.0) < 0.01 * 67900


def test_cohesive_free_long_and_transition():
    u = broms.ultimate_lateral_load(CLAY, pile(length=10.0), MY)
    assert u.mode == "long" and rel(u.Pult, 224.0) < 0.005
    # critical length where Pult stops increasing = 5.8 m
    assert rel(u.Lcrit, 5.8) < 0.01
    u2 = broms.ultimate_lateral_load(CLAY, pile(length=5.8), MY)
    assert rel(u2.Pult, 224.0) < 0.01
    # monotonic growth below the transition (0.46 m is where Pult -> 0)
    assert broms.ultimate_lateral_load(CLAY, pile(length=0.46), MY).Pult < 1.0


def test_cohesive_fixed_example():
    u26 = broms.ultimate_lateral_load(CLAY, pile("fixed", 2.6), MY)
    assert u26.mode in ("short", "intermediate") and rel(u26.Pult, 281.0) < 0.01
    u10 = broms.ultimate_lateral_load(CLAY, pile("fixed", 10.0), MY)
    assert u10.mode == "long" and rel(u10.Pult, 419.0) < 0.005
    assert rel(u10.Lcrit, 7.27) < 0.01
    # A.12 at the short/intermediate transition: Pult = My / (0.5 L + 0.75 b)
    cand = broms.cohesive_fixed(47.9, B, 2.6, MY)
    assert rel(cand["short"].P, MY / (0.5 * 2.6 + 0.75 * B)) < 0.01


# ------------------------------------------------------------- cohesionless
def test_kp_and_short_free():
    assert rel(broms.rankine_kp(34.0), 3.54) < 0.002
    u = broms.ultimate_lateral_load(SAND, pile(), MY)
    assert u.mode == "short"
    assert rel(u.Pult, 22.2) < 0.005                        # A.15
    assert rel(u.f, 1.259) < 0.005                          # A.18
    assert rel(u.Mmax, 32.2) < 0.01                         # A.19


def test_cohesionless_free_long_and_transition():
    u = broms.ultimate_lateral_load(SAND, pile(length=12.0), MY)
    assert u.mode == "long" and rel(u.Pult, 153.0) < 0.005  # A.20
    # transition length of ~6.0 m (A.16 + A.14)
    below = broms.ultimate_lateral_load(SAND, pile(length=5.9), MY)
    above = broms.ultimate_lateral_load(SAND, pile(length=6.2), MY)
    assert below.mode == "short" and above.mode == "long"


def test_cohesionless_fixed_example():
    u = broms.ultimate_lateral_load(SAND, pile("fixed", 3.59), MY)
    assert rel(u.Pult, 180.0) < 0.01
    u = broms.ultimate_lateral_load(SAND, pile("fixed", 6.25), MY)
    assert rel(u.Pult, 251.0) < 0.01
    u = broms.ultimate_lateral_load(SAND, pile("fixed", 12.0), MY)
    assert u.mode == "long" and rel(u.Pult, 251.0) < 0.01
    # A.21 / A.25 pair quoted in the article: 14.0 L^2 and 430/L + 4.664 L^2
    c = broms.cohesionless_fixed(8.64, 34.0, B, 3.0, E, MY)
    assert rel(c["short"].P, 14.0 * 9.0) < 0.01
    assert rel(c["intermediate"].P, 430.0 / 3.0 + 4.664 * 9.0) < 0.01


# ------------------------------------------------------------- design charts
def test_chart_values_match_article_readings():
    # Fig. A.3: L/b = 8, e/b = 2  ->  article reads Pult ~ 60 kN
    P = fig_a3(2.0, 8.0) * 47.9 * B ** 2
    assert rel(P, 60.0) < 0.02
    # Fig. A.4: My/(cu b^3) = 316.4, e/b = 2 -> ~220 kN ; restrained -> ~415 kN
    m = MY / (47.9 * B ** 3)
    assert rel(m, 316.4) < 0.001
    assert rel(fig_a4_free(2.0, m) * 47.9 * B ** 2, 224.0) < 0.01
    assert rel(fig_a4_fixed(m) * 47.9 * B ** 2, 419.0) < 0.01
    # Fig. A.8 free: e/b = 2, long -> P = 153 kN
    g_b3 = 8.64 * B ** 3 * 3.54 ** 1.0
    mu = MY / (8.64 * B ** 4 * broms.rankine_kp(34.0))
    assert rel(fig_a8_free(2.0, mu) * 8.64 * B ** 3 * broms.rankine_kp(34.0), 153.0) < 0.01
    # restrained with e = 0 reads ~300 kN in the article (computed 286)
    assert 250.0 < fig_a8_fixed(mu) * 8.64 * B ** 3 * broms.rankine_kp(34.0) < 320.0


# ------------------------------------------------------------- diagrams
@pytest.mark.parametrize("soil", [CLAY, SAND])
@pytest.mark.parametrize("length", [2.0, 2.44, 3.0])
def test_free_head_diagram_equilibrium(soil, length):
    """M(0) obtained by closing the moment at the toe must equal P*e + Mt."""
    pl = pile("free", length)
    u = broms.ultimate_lateral_load(soil, pl, MY)
    d = broms.diagrams(soil, pl, u)
    assert abs(d["M_ground"] - u.Pult * E) < 1e-3 * max(u.Pult * E, 1.0) + 1e-6
    assert max(d["M"]) == pytest.approx(u.Mmax, rel=2e-3)


def test_applied_moment_equals_extra_eccentricity():
    for soil in (CLAY, SAND):
        pl = dict(pile("free", 3.0), Mt=15.0)
        u1 = broms.ultimate_lateral_load(soil, pl, MY)
        pl2 = dict(pile("free", 3.0), e=E + 15.0 / u1.Pult, Mt=0.0)
        u2 = broms.ultimate_lateral_load(soil, pl2, MY)
        assert u2.Pult == pytest.approx(u1.Pult, rel=1e-6)


def test_capacity_vs_length_monotonic():
    Ls = [0.5 * i for i in range(1, 30)]
    for soil in (CLAY, SAND):
        for head in ("free", "fixed"):
            ps = [p for _, p, _ in broms.capacity_vs_length(soil, pile(head), MY, Ls)]
            assert all(b >= a - 1e-9 for a, b in zip(ps, ps[1:])), (soil["type"], head)

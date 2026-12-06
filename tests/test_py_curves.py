import numpy as np
from ilateralpile import py_solve, py_load_curve

CLAY = {"type": "cohesive", "cu": 71.8, "gamma": 8.95, "eps50": 0.01, "J": 0.5, "cyc": False}
SAND = {"type": "cohesionless", "gamma": 9.5, "phi": 35.0, "knh": 16300.0, "cyc": False}


def _sum_p(r):
    z, p, i0 = r["z"], r["p"], r["i_ground"]
    return float(np.sum(0.5 * (p[i0:-1] + p[i0 + 1:]) * np.diff(z[i0:])))


def test_equilibrium_clay_and_sand():
    rc = py_solve(1.4e5, 7.62, 0.9144, 0.9144, CLAY, P=133.0)
    rs = py_solve(1.4e5, 10.0, 0.5, 0.6, SAND, P=100.0)
    assert rc["converged"] and rs["converged"]
    assert abs(_sum_p(rc) - 133.0) < 1e-5 and abs(_sum_p(rs) - 100.0) < 1e-5


def test_softening_and_yield_stop():
    a = py_solve(1.4e5, 7.62, 0.9144, 0.9144, CLAY, P=50.0)
    b = py_solve(1.4e5, 7.62, 0.9144, 0.9144, CLAY, P=200.0)
    assert abs(b["y_head"]) / abs(a["y_head"]) > 4.0
    lc = py_load_curve(1.4e5, 7.62, 0.9144, 0.9144, CLAY, My=400.0, P_max=300.0, steps=30, y_allow=0.0254)
    assert lc["status"] == "yield" and 0 < lc["P_defl"] < lc["P_struct"]

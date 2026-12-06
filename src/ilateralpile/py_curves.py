"""Nonlinear p-y analysis of a laterally loaded pile.

Matlock (1970) soft clay (static and cyclic) and Reese, Cox & Koop (1974) sand
with the hyperbolic-tangent shape of O'Neill & Murchison (1983) / API RP 2A.
The pile is the same Hermite-cubic beam as :mod:`ilateralpile.beam`; every soil
node carries the secant stiffness k_s = p(y)/y of its p-y curve and the system
is iterated (geometric-mean damping) until the deflections stop changing.

This module is the reference implementation; ``web/js/core.js`` (pySolve,
pyLoadCurve) must reproduce it (see tests/fixtures/parity.json, key "py").

UNITS: consistent set (the high-level API uses kN, m, kPa).
Soil dict: cohesive  -> cu, gamma, eps50 (0.01), J (0.5), cyc (False)
           cohesionless -> gamma, phi (deg), knh (initial modulus rate k, force/length^3), cyc
"""
from __future__ import annotations

import math
from typing import Callable, Dict, List, Optional

import numpy as np

from .beam import solve_pile


def node_positions(L: float, e: float, nb: int):
    hh = L / nb
    na = max(2, int(math.ceil(e / hh))) if e > 0 else 0
    z = [-e + e * i / na for i in range(na)] + [L * i / nb for i in range(nb + 1)]
    return z, na


def sand_pu(gamma: float, phi_deg: float, b: float, z: float) -> float:
    phi = math.radians(phi_deg)
    al, be, K0 = phi / 2.0, math.pi / 4.0 + phi / 2.0, 0.4
    Ka = math.tan(math.pi / 4.0 - phi / 2.0) ** 2
    tb, ta, tp, tbp = math.tan(be), math.tan(al), math.tan(phi), math.tan(be - phi)
    pst = gamma * z * (K0 * z * tp * math.sin(be) / (tbp * math.cos(al))
                       + tb / tbp * (b + z * tb * ta) + K0 * z * tb * (tp * math.sin(be) - ta) - Ka * b)
    psd = Ka * b * gamma * z * (tb ** 8 - 1.0) + K0 * b * gamma * z * tp * tb ** 4
    return max(min(pst, psd), 0.0)


class Curve:
    """p-y curve at one depth: ``p(y)``, secant stiffness ``k(y)``, plateau ``pcap``."""

    def __init__(self, soil: Dict, b: float, z: float):
        zz = max(z, 0.0)
        self.soil, self.b, self.zz = soil, b, zz
        if soil["type"] == "cohesive":
            cu, gam = soil["cu"], soil.get("gamma", 0.0) or 0.0
            J = soil.get("J", 0.5)
            J = 0.5 if J is None else J
            e50 = soil.get("eps50", 0.01) or 0.01
            self.cyc = bool(soil.get("cyc", False))
            self.pu = min((3.0 + gam * zz / cu + J * zz / b) * cu * b, 9.0 * cu * b)
            self.pcap = self.pu
            self.y50 = 2.5 * e50 * b
            self.zr = 6.0 * b / (gam * b / cu + J)
            self.y0 = 0.01 * self.y50
        else:
            self.cyc = bool(soil.get("cyc", False))
            self.pu = sand_pu(soil["gamma"], soil["phi"], b, zz)
            self.A = 0.9 if self.cyc else max(3.0 - 0.8 * zz / b, 0.9)
            self.pcap = self.A * self.pu
            self.kz = (soil.get("knh", 0.0) or 0.0) * zz
            self.y50 = None
            self.y0 = 1e-9
        self.clay = soil["type"] == "cohesive"

    def p(self, y: float) -> float:
        if self.clay:
            a = abs(y)
            r = a / self.y50
            pu = self.pu
            if not self.cyc:
                v = pu if r >= 8.0 else 0.5 * pu * math.cbrt(r)
            elif r <= 3.0:
                v = 0.5 * pu * math.cbrt(r)
            else:
                p3 = 0.72 * pu
                pz = p3 if self.zz >= self.zr else p3 * self.zz / self.zr
                v = pz if r >= 15.0 else p3 + (pz - p3) * (r - 3.0) / 12.0
            return -v if y < 0 else v
        if self.pu <= 0 or self.kz <= 0:
            return 0.0
        return self.A * self.pu * math.tanh(self.kz * y / (self.A * self.pu))

    def k(self, y: float) -> float:
        if self.clay:
            a = max(abs(y), self.y0)
            return abs(self.p(a)) / a
        if self.pu <= 0 or self.kz <= 0:
            return 0.0
        a = abs(y)
        x = self.kz * a / (self.A * self.pu)
        return self.kz if x < 1e-6 else self.A * self.pu * math.tanh(x) / a


def py_solve(EI: float, L: float, e: float, b: float, soil: Dict, *, head: str = "free",
             P: float = 1.0, Mt: float = 0.0, n_below: int = 120, k_init=None) -> Dict:
    z, na = node_positions(L, e, n_below)
    N = len(z)
    curves: List[Optional[Curve]] = [None if zz < -1e-12 else Curve(soil, b, zz) for zz in z]
    if k_init is not None:
        kn = np.array(k_init, dtype=float)
    else:
        kn = np.array([c.k(0.0) if c else 0.0 for c in curves])
    prev = None
    conv = False
    sol = None
    it = 0
    for it in range(120):
        sol = solve_pile(EI, L, e, b, kind="constant", k=1.0, head=head, P=P, Mt=Mt,
                         n_below=n_below, k_nodal=kn)
        y = sol["y"]
        ymax = float(np.max(np.abs(y)))
        dmax = float(np.max(np.abs(y - prev))) if prev is not None else 0.0
        if prev is not None and dmax <= 1e-6 * ymax + 1e-14:
            conv = True
            break
        if ymax > 0.6 * b * 4.0:
            break
        prev = y.copy()
        for i, c in enumerate(curves):
            if c is None:
                continue
            kk = c.k(float(y[i]))
            kn[i] = math.exp(0.5 * math.log(kn[i]) + 0.5 * math.log(kk)) if (kn[i] > 0 and kk > 0) else kk
    y = sol["y"]
    p = np.zeros(N)
    pu = np.zeros(N)
    for i, c in enumerate(curves):
        if c is not None:
            p[i] = kn[i] * y[i]
            pu[i] = c.pcap
    mm, im, rmax = 0.0, na, 0.0
    for i in range(na, N):
        if abs(sol["M"][i]) > mm:
            mm, im = abs(sol["M"][i]), i
        if pu[i] > 0 and z[i] >= b:
            rmax = max(rmax, abs(p[i]) / pu[i])
    return {"z": np.array(z), "y": y, "theta": sol["theta"], "M": sol["M"], "V": sol["V"], "p": p,
            "pu": pu, "k_sec": kn, "i_ground": na, "y_head": float(y[0]), "y_ground": float(y[na]),
            "M_max": mm, "z_Mmax": z[im], "ratio_max": rmax, "converged": conv, "iters": it + 1}


def py_load_curve(EI, L, e, b, soil, *, head="free", mr=0.0, My=None, P_max, steps=40, y_allow=None) -> Dict:
    """Load-deflection response with load increments. Stops at structural yield
    (M_max >= My) or at non-convergence. ``mr`` is M/P at the head (free head)."""
    out = {"P": [0.0], "y_head": [0.0], "y_ground": [0.0], "M_max": [0.0], "ratio": [0.0],
           "P_struct": None, "P_defl": None, "status": "maxLoad"}
    k_init = None
    for i in range(1, steps + 1):
        P = P_max * i / steps
        r = py_solve(EI, L, e, b, soil, head=head, P=P, Mt=(-mr * P if head == "free" else 0.0), k_init=k_init)
        if not r["converged"]:
            out["status"] = "noConv"
            break
        k_init = r["k_sec"]
        yh = abs(r["y_head"])
        if out["P_defl"] is None and y_allow and yh >= y_allow:
            yp, Pp = out["y_head"][-1], out["P"][-1]
            out["P_defl"] = Pp + (P - Pp) * (y_allow - yp) / (yh - yp)
        out["P"].append(P)
        out["y_head"].append(yh)
        out["y_ground"].append(abs(r["y_ground"]))
        out["M_max"].append(r["M_max"])
        out["ratio"].append(r["ratio_max"])
        if My and r["M_max"] >= My:
            Mp, Pq = out["M_max"][-2], out["P"][-2]
            out["P_struct"] = Pq + (P - Pq) * (My - Mp) / (r["M_max"] - Mp)
            out["status"] = "yield"
            break
    return out

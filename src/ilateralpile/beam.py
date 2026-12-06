"""Elastic beam on a Winkler foundation for the service-load (deflection) range.

Broms (Appendix A.1.2 / A.2.2) predicts deflections with a coefficient of
subgrade reaction that is

* constant with depth in cohesive soil:           p = kh * b * y
* linear with depth in cohesionless soil (Terzaghi): p = nh * z * y   (A.26)

and recommends the elastic model only up to about 1/3 - 1/2 of the ultimate
load. This module solves that model numerically with Euler-Bernoulli beam
finite elements (any pile stiffness, any head fixity, any ``e``) so that the
whole deflection, moment and shear profiles can be plotted, not only the
groundline deflection.

UNITS: consistent set (the high-level API uses kN, m).
z is depth below ground (positive down); the pile extends from z = -e (load
level / cap) to z = L. Springs act only for z >= 0.
"""
from __future__ import annotations

import math
from typing import Dict, Optional

import numpy as np


def solve_pile(EI: float, L: float, e: float, b: float, *, kind: str,
               k: float, head: str = "free", P: float = 1.0, Mt: float = 0.0,
               n_below: int = 120, n_above: int = 0,
               k_nodal=None) -> Dict[str, np.ndarray]:
    """Solve a laterally loaded pile.

    kind : 'constant' -> spring per unit length = k * b   (k = kh, force/length^3)
           'linear'   -> spring per unit length = k * z   (k = nh, force/length^3)
    head : 'free'  -> P and Mt applied at z = -e
           'fixed' -> rotation at z = -e restrained, P applied there
    k_nodal : optional per-node soil stiffness per unit length (force/length^2) that
              replaces the kind/k law (used by the nonlinear p-y analysis).
    Returns dict with z, y, theta, M, V, p (soil reaction per unit length) and
    scalars y_ground, y_head, theta_ground.
    """
    h = L / n_below
    if e > 0 and n_above <= 0:
        n_above = max(2, int(math.ceil(e / h)))
    za = [-e + e * i / n_above for i in range(n_above)] if e > 0 else []
    zb = [L * i / n_below for i in range(n_below + 1)]
    z = np.array(za + zb)
    N = len(z)
    ndof = 2 * N
    K = np.zeros((ndof, ndof))
    # beam stiffness
    for i in range(N - 1):
        hh = z[i + 1] - z[i]
        c = EI / hh ** 3
        ke = c * np.array([
            [12, 6 * hh, -12, 6 * hh],
            [6 * hh, 4 * hh ** 2, -6 * hh, 2 * hh ** 2],
            [-12, -6 * hh, 12, -6 * hh],
            [6 * hh, 2 * hh ** 2, -6 * hh, 4 * hh ** 2]])
        idx = [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 3]
        K[np.ix_(idx, idx)] += ke
    # lumped Winkler springs (z >= 0)
    kz = np.zeros(N)
    for i in range(N):
        if z[i] < -1e-12:
            continue
        trib = 0.0
        if i > 0 and z[i - 1] >= -1e-12:
            trib += 0.5 * (z[i] - z[i - 1])
        if i < N - 1:
            trib += 0.5 * (z[i + 1] - z[i])
        if k_nodal is not None:
            kline = float(k_nodal[i])
        else:
            kline = k * b if kind == "constant" else k * max(z[i], 0.0)
        kz[i] = kline * trib
        K[2 * i, 2 * i] += kz[i]
    F = np.zeros(ndof)
    F[0] = P
    F[1] = Mt if head == "free" else 0.0
    free = list(range(ndof))
    if head == "fixed":
        free.remove(1)
    sol = np.zeros(ndof)
    sol[free] = np.linalg.solve(K[np.ix_(free, free)], F[free])
    y = sol[0::2]
    th = sol[1::2]
    # element-wise curvature and shear, averaged at nodes
    M = np.zeros(N)
    V = np.zeros(N)
    cnt = np.zeros(N)
    for i in range(N - 1):
        hh = z[i + 1] - z[i]
        y1, t1, y2, t2 = y[i], th[i], y[i + 1], th[i + 1]
        for xi, node in ((0.0, i), (1.0, i + 1)):
            ypp = ((-6 + 12 * xi) * y1 / hh ** 2 + (-4 + 6 * xi) * t1 / hh
                   + (6 - 12 * xi) * y2 / hh ** 2 + (-2 + 6 * xi) * t2 / hh)
            M[node] += EI * ypp
            V[node] += EI * (12 * y1 / hh ** 3 + 6 * t1 / hh ** 2
                             - 12 * y2 / hh ** 3 + 6 * t2 / hh ** 2)
            cnt[node] += 1
    M /= cnt
    V /= cnt
    if k_nodal is not None:
        pz = np.where(z >= -1e-12, np.asarray(k_nodal, dtype=float) * y, 0.0)
    else:
        pz = np.where(z >= -1e-12, (k * b if kind == "constant" else k * np.maximum(z, 0.0)) * y, 0.0)
    ig = n_above  # index of z = 0
    return {"z": z, "y": y, "theta": th, "M": M, "V": V, "p": pz,
            "y_ground": float(y[ig]), "y_head": float(y[0]),
            "theta_ground": float(th[ig])}


def service_response(EI, L, e, b, *, kind, k, head, P, Mt=0.0, n_below=120):
    """Superpose unit-load solutions (the model is linear)."""
    r1 = solve_pile(EI, L, e, b, kind=kind, k=k, head=head, P=1.0, Mt=0.0,
                    n_below=n_below)
    out = {key: (P * v if isinstance(v, np.ndarray) else P * v) for key, v in r1.items()
           if key != "z"}
    out["z"] = r1["z"]
    if head == "free" and Mt != 0.0:
        r2 = solve_pile(EI, L, e, b, kind=kind, k=k, head=head, P=0.0, Mt=1.0,
                        n_below=n_below)
        for key in out:
            if key != "z":
                out[key] = out[key] + Mt * r2[key]
    return out


# ------------------------------------------------------------------ closed forms
def rigid_head_deflection(P, e, L, b, *, kind, k, head="free"):
    """Groundline deflection of a rigid (short) pile, derived from the two
    equilibrium equations of rigid-body translation + rotation."""
    if kind == "constant":
        s0, s1 = k * b, 0.0
    else:
        s0, s1 = 0.0, k
    I0 = s0 * L + s1 * L ** 2 / 2.0
    I1 = s0 * L ** 2 / 2.0 + s1 * L ** 3 / 3.0
    I2 = s0 * L ** 3 / 3.0 + s1 * L ** 4 / 4.0
    if head == "fixed":
        return P / I0
    # P = y0*I0 - th*I1 ; -P*e = y0*I1 - th*I2   (u = y0 - th*z)
    det = -I0 * I2 + I1 * I1
    return (P * (-I2) - (-I1) * (-P * e)) / det


def hetenyi_long_free(P, M0, b, kh, EI):
    """Semi-infinite pile, constant subgrade modulus (Hetenyi): groundline
    deflection y0 = 2 beta (P + beta M0) / (kh b)."""
    kl = kh * b
    beta = (kl / (4.0 * EI)) ** 0.25
    return 2.0 * beta * (P + beta * M0) / kl


def matlock_reese_long_free(P, M0, nh, EI):
    """Semi-infinite pile, soil modulus Es = nh z (Matlock & Reese):
    y0 = 2.435 P T^3/EI + 1.623 M0 T^2/EI,  T = (EI/nh)^(1/5)."""
    T = (EI / nh) ** 0.2
    return 2.435 * P * T ** 3 / EI + 1.623 * M0 * T ** 2 / EI


def relative_stiffness(EI, kind, k, b):
    """beta (constant) or eta (linear) in 1/length; Broms' classification:
    constant: beta*L < 1.5 rigid, > 2.5 flexible; linear: eta*L < 2 rigid, > 4 flexible."""
    if kind == "constant":
        return (k * b / (4.0 * EI)) ** 0.25
    return (k / EI) ** 0.2

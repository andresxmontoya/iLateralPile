"""Data for Broms' design charts (Figures A.3, A.4, A.8) generated from the
closed-form equations, so the web app and the Python package draw the same
curves.

All quantities are the dimensionless groups used on the article's axes.
"""
from __future__ import annotations

import math
from typing import Dict, List

from .broms import C_LONG, SQ23, _quad_pos

E_OVER_B_COHESIVE = (0, 1, 2, 4, 8, 16)
E_OVER_B_COHESIONLESS = (0, 1, 2, 4, 8, 16, 32)


def fig_a3(e_over_b: float, Lb: float) -> float:
    """Short free-head pile, cohesive: P/(cu b^2) at L/b (Eqs. A.2-A.5)."""
    lam = Lb - 1.5
    if lam <= 0:
        return 0.0
    return _quad_pos(1.0 / 36.0, e_over_b + 1.5 + 0.5 * lam, -2.25 * lam ** 2)


def fig_a4_free(e_over_b: float, m: float) -> float:
    """Long free-head pile, cohesive: P/(cu b^2) at My/(cu b^3) = m (A.3)."""
    return _quad_pos(1.0 / 18.0, e_over_b + 1.5, -m)


def fig_a4_fixed(m: float) -> float:
    """Long restrained pile, cohesive (e = 0): P/(cu b^2), My = M+ = M- (A.11)."""
    return _quad_pos(1.0 / 18.0, 1.5, -2.0 * m)


def fig_a8_free(e_over_b: float, mu: float) -> float:
    """Long free-head pile, cohesionless: P/(gamma b^3 Kp) at My/(gamma b^4 Kp)
    = mu. Solves  pi * (e/b + 0.544 sqrt(pi)) = mu  (A.20)."""
    lo, hi = 0.0, 1.0
    while hi * (e_over_b + C_LONG * math.sqrt(hi)) < mu:
        hi *= 2.0
    for _ in range(200):
        mid = 0.5 * (lo + hi)
        if mid * (e_over_b + C_LONG * math.sqrt(mid)) < mu:
            lo = mid
        else:
            hi = mid
    return 0.5 * (lo + hi)


def fig_a8_fixed(mu: float) -> float:
    """Long restrained pile, cohesionless (e = 0): pi^1.5 * 0.544 = 2 mu (A.24)."""
    return (2.0 * mu / C_LONG) ** (2.0 / 3.0)

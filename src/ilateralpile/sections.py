"""Pile section capacities with U.S. practice.

* Steel pipe piles - AISC 360-22 Section F8 (round HSS / pipe flexure) and
  Section H1 (axial-flexure interaction); materials ASTM A252 / A53 / A500.
* Circular reinforced-concrete drilled shafts - ACI 318-19 rectangular stress
  block and strain compatibility, strength-reduction factor per ACI 318-19
  Table 21.2.2.

UNITS: SI-consistent (kN, m, kPa => moments in kN*m). All functions are
dimensionally homogeneous, so any consistent set also works.
"""
from __future__ import annotations

import math
from typing import Dict, Optional

# --- unit constants -------------------------------------------------------
KSI_TO_KPA = 6894.757293168
IN_TO_M = 0.0254
FT_TO_M = 0.3048
KIP_TO_KN = 4.4482216152605
E_STEEL_KPA = 200_000_000.0          # 29,000 ksi  ~ 200 GPa

# --- materials (minimum specified yield, ksi) -------------------------------
STEEL_GRADES = {
    "ASTM A252 Grade 1": 30.0,
    "ASTM A252 Grade 2": 35.0,
    "ASTM A252 Grade 3": 45.0,
    "ASTM A53 Grade B": 35.0,
    "ASTM A500 Grade B (round)": 42.0,
    "ASTM A500 Grade C (round)": 46.0,
    "ASTM A1085 Grade A": 50.0,
}


# --------------------------------------------------------------------------
# steel pipe
# --------------------------------------------------------------------------
def steel_pipe(D: float, t: float, Fy: float, E: float = E_STEEL_KPA,
               corrosion: float = 0.0) -> Dict[str, float]:
    """Round pipe in flexure per AISC 360-22 F8.

    D outside diameter, t nominal wall, Fy yield stress, E modulus (same stress
    unit as Fy), ``corrosion`` wall loss (same unit as t) deducted from t.
    Returns section properties and nominal flexural strength Mn.
    """
    te = max(t - corrosion, 1e-9)
    d = D - 2.0 * te
    A = math.pi / 4.0 * (D ** 2 - d ** 2)
    I = math.pi / 64.0 * (D ** 4 - d ** 4)
    S = I / (D / 2.0)
    Z = (D ** 3 - d ** 3) / 6.0
    lam = D / te
    lam_p = 0.07 * E / Fy
    lam_r = 0.31 * E / Fy
    Mp = Fy * Z
    if lam <= lam_p:
        cls, Mn = "compact", Mp
    elif lam <= lam_r:
        cls, Mn = "noncompact", min((0.021 * E / lam + Fy) * S, Mp)
    else:
        cls, Mn = "slender", min(0.33 * E / lam, Fy) * S
    return {"D": D, "t": te, "A": A, "I": I, "S": S, "Z": Z, "Mp": Mp, "Mn": Mn,
            "lambda": lam, "lambda_p": lam_p, "lambda_r": lam_r, "class": cls,
            "EI": E * I, "Py": Fy * A, "Fy": Fy}


def flexure_with_axial(Mn: float, Pr: float, Pc: float) -> float:
    """Available flexural strength reduced for axial load, AISC 360-22 H1-1
    solved for Mr (Pr, Pc same sign-free magnitudes, soil-braced pile)."""
    r = min(abs(Pr) / Pc, 1.0) if Pc > 0 else 0.0
    if r >= 0.2:
        return max(Mn * 9.0 / 8.0 * (1.0 - r), 0.0)
    return Mn * (1.0 - 0.5 * r)


# --------------------------------------------------------------------------
# reinforced-concrete circular section
# --------------------------------------------------------------------------
def beta1(fc_kpa: float) -> float:
    """ACI 318-19 Table 22.2.2.4.3."""
    fc = fc_kpa / KSI_TO_KPA
    if fc <= 4.0:
        return 0.85
    return max(0.85 - 0.05 * (fc - 4.0), 0.65)


def rc_circular(D: float, cover: float, d_spiral: float, n_bars: int,
                d_bar: float, fc: float, fy: float, P_axial: float = 0.0,
                Es: float = E_STEEL_KPA, spiral: bool = True) -> Dict[str, float]:
    """Nominal moment Mn of a circular RC section at a given nominal axial
    compression ``P_axial`` (tension negative), ACI 318-19.

    D diameter, cover clear cover to the spiral/tie, d_spiral spiral/tie bar
    diameter, n_bars longitudinal bars equally spaced, d_bar their diameter,
    fc f'c, fy yield, all in kN-m-kPa. Bending about a diameter.
    """
    r = D / 2.0
    rs = r - cover - d_spiral - d_bar / 2.0
    Ab = math.pi * d_bar ** 2 / 4.0
    Ag = math.pi * D ** 2 / 4.0
    Ast = n_bars * Ab
    b1 = beta1(fc)
    d_i = [r - rs * math.cos(2.0 * math.pi * i / n_bars) for i in range(n_bars)]
    ey = fy / Es

    def forces(c: float):
        a = min(b1 * c, D)
        if a >= D - 1e-12:
            Ac, ybar = Ag, 0.0
        else:
            al = math.acos((r - a) / r)
            seg = al - math.sin(al) * math.cos(al)
            Ac = r * r * seg
            ybar = 2.0 * r * math.sin(al) ** 3 / (3.0 * seg) if seg > 0 else 0.0
        Cc = 0.85 * fc * Ac
        Pn, Mn = Cc, Cc * ybar
        for d in d_i:
            eps = 0.003 * (c - d) / c
            fs = max(-fy, min(fy, Es * eps))
            if d < a:
                fs -= 0.85 * fc
            F = fs * Ab
            Pn += F
            Mn += F * (r - d)
        return Pn, Mn

    P0 = 0.85 * fc * (Ag - Ast) + fy * Ast
    lo, hi = 1e-4 * D, 30.0 * D
    Plo, _ = forces(lo)
    Phi, _ = forces(hi)
    if P_axial >= Phi - 1e-9 or P_axial <= Plo + 1e-9:
        return {"Mn": 0.0, "phi": 0.65, "phiMn": 0.0, "c": float("nan"),
                "eps_t": float("nan"), "P0": P0, "Ag": Ag, "Ast": Ast, "ok": False}
    for _ in range(200):
        mid = 0.5 * (lo + hi)
        if forces(mid)[0] < P_axial:
            lo = mid
        else:
            hi = mid
    c = 0.5 * (lo + hi)
    _, Mn = forces(c)
    d_max = max(d_i)
    eps_t = 0.003 * (d_max - c) / c                      # tension positive
    phi_c = 0.75 if spiral else 0.65
    if eps_t <= ey:
        phi = phi_c
    elif eps_t >= ey + 0.003:
        phi = 0.90
    else:
        phi = phi_c + (0.90 - phi_c) * (eps_t - ey) / 0.003
    Ec = 4700.0 * math.sqrt(fc / 1000.0) * 1000.0         # kPa (ACI: 4700 sqrt(f'c MPa))
    return {"Mn": Mn, "phi": phi, "phiMn": phi * Mn, "c": c, "eps_t": eps_t,
            "P0": P0, "Ag": Ag, "Ast": Ast, "Ec": Ec, "Ig": math.pi * D ** 4 / 64.0,
            "beta1": b1, "ok": True}


def rc_square(B: float, cover: float, d_tie: float, n_bars: int, d_bar: float,
              fc: float, fy: float, P_axial: float = 0.0, Es: float = E_STEEL_KPA,
              spiral: bool = False) -> Dict[str, float]:
    """Nominal moment Mn of a square, tied RC section (bending about an axis
    parallel to a face) at a given nominal axial compression, ACI 318-19.

    Bars are equally spaced round the perimeter, n_bars = 4 (m - 1) with m bars
    per face (n_bars is rounded to a multiple of 4). Layers are counted from the
    compression face: m bars in the two outer layers, 2 in each inner layer.
    Units kN-m-kPa.
    """
    nb = max(4, int(round(n_bars / 4.0)) * 4)
    m = nb // 4 + 1
    Ab = math.pi * d_bar ** 2 / 4.0
    Ag, Ast = B * B, nb * Ab
    b1, ey = beta1(fc), fy / Es
    x0 = cover + d_tie + d_bar / 2.0
    sp = (B - 2.0 * x0) / (m - 1)
    d_i = [x0 + i * sp for i in range(m)]
    cnt = [m if i in (0, m - 1) else 2 for i in range(m)]

    def forces(c: float):
        a = min(b1 * c, B)
        Cc = 0.85 * fc * B * a
        Pn, Mn = Cc, Cc * (B / 2.0 - a / 2.0)
        for d, n in zip(d_i, cnt):
            eps = 0.003 * (c - d) / c
            fs = max(-fy, min(fy, Es * eps))
            if d < a:
                fs -= 0.85 * fc
            F = fs * Ab * n
            Pn += F
            Mn += F * (B / 2.0 - d)
        return Pn, Mn

    P0 = 0.85 * fc * (Ag - Ast) + fy * Ast
    Ec = 4700.0 * math.sqrt(fc / 1000.0) * 1000.0
    Ig = B ** 4 / 12.0
    lo, hi = 1e-4 * B, 30.0 * B
    if P_axial >= forces(hi)[0] - 1e-9 or P_axial <= forces(lo)[0] + 1e-9:
        return {"Mn": 0.0, "phi": 0.65, "phiMn": 0.0, "c": float("nan"), "eps_t": float("nan"),
                "P0": P0, "Ag": Ag, "Ast": Ast, "Ec": Ec, "Ig": Ig, "beta1": b1, "ok": False,
                "n_bars": nb, "per_face": m}
    for _ in range(200):
        mid = 0.5 * (lo + hi)
        if forces(mid)[0] < P_axial:
            lo = mid
        else:
            hi = mid
    c = 0.5 * (lo + hi)
    Mn = forces(c)[1]
    eps_t = 0.003 * (d_i[-1] - c) / c
    phi_c = 0.75 if spiral else 0.65
    if eps_t <= ey:
        phi = phi_c
    elif eps_t >= ey + 0.003:
        phi = 0.90
    else:
        phi = phi_c + (0.90 - phi_c) * (eps_t - ey) / 0.003
    return {"Mn": Mn, "phi": phi, "phiMn": phi * Mn, "c": c, "eps_t": eps_t, "P0": P0, "Ag": Ag,
            "Ast": Ast, "Ec": Ec, "Ig": Ig, "beta1": b1, "ok": True, "n_bars": nb, "per_face": m}

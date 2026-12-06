"""Broms (1964a, 1964b, 1965) ultimate lateral resistance of single piles.

Implements Appendix A of "Broms method for analysis of single piles under
lateral loading" (Eqs. A.1 - A.26), for

* cohesive soil   (undrained shear strength ``cu``; resistance 9*cu*b below 1.5 b)
* cohesionless soil (resistance 3*Kp*gamma*b*z)

with free-head (unrestrained) and fixed-head (restrained against rotation)
piles, and with the three failure modes of each (short / intermediate / long).

UNITS: every equation is dimensionally homogeneous, so any *consistent* unit
set works (kN-m-kPa-kN/m3, or kip-ft-ksf-kcf, ...). The web app and the
high-level API work in SI (kN, m, kPa, kN/m3).

Sign/geometry conventions
-------------------------
``z`` is depth below the ground surface (positive down). ``P`` is the lateral
load applied at height ``e`` above the ground surface. ``Mt`` is an optional
moment applied at the pile head (free-head only), same sense as ``P * e``.
``My`` is the pile moment capacity ("yield moment" in Broms' notation; the
worked example in the article uses the plastic moment ``Fy * Z``).

Faithfulness notes
------------------
* Published equations are followed exactly. In particular the fixed-head
  cohesive equations (A.6 - A.12) and the fixed-head cohesionless short /
  intermediate equations (A.21, A.22) do not contain the load eccentricity
  ``e``; only the long fixed-head cohesionless equation (A.24) does.
* ``0.816 = sqrt(2/3)`` and ``0.544 = (2/3) * sqrt(2/3)`` are used at full
  precision (the article rounds them).
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Dict, List, Optional

SQ23 = math.sqrt(2.0 / 3.0)          # 0.8165  (Eq. A.18 / A.23, article: 0.816)
C_LONG = (2.0 / 3.0) * SQ23          # 0.5443  (Eq. A.20 / A.24, article: 0.544)


# --------------------------------------------------------------------------
# helpers
# --------------------------------------------------------------------------
def rankine_kp(phi_deg: float) -> float:
    """Rankine passive coefficient, Eq. A.13: Kp = tan^2(45 + phi/2)."""
    return math.tan(math.radians(45.0 + phi_deg / 2.0)) ** 2


def _quad_pos(a: float, b: float, c: float) -> float:
    """Positive root of a*x^2 + b*x + c = 0 (a > 0). 0 if no positive root."""
    disc = b * b - 4.0 * a * c
    if disc < 0:
        return 0.0
    x = (-b + math.sqrt(disc)) / (2.0 * a)
    return max(x, 0.0)


def _bisect_increasing(fun, hi_guess: float = 1.0) -> float:
    """Root of an increasing function fun(P) with fun(0) <= 0 (P >= 0)."""
    if fun(0.0) >= 0.0:
        return 0.0
    hi = hi_guess
    for _ in range(200):
        if fun(hi) > 0.0:
            break
        hi *= 2.0
    lo = 0.0
    for _ in range(200):
        mid = 0.5 * (lo + hi)
        if fun(mid) > 0.0:
            hi = mid
        else:
            lo = mid
        if hi - lo <= 1e-14 * max(hi, 1.0):
            break
    return 0.5 * (lo + hi)


@dataclass
class Mode:
    """One candidate failure mechanism."""
    name: str                 # 'short' | 'intermediate' | 'long'
    P: float                  # ultimate lateral load of this mechanism
    f: float = 0.0            # depth (below 1.5b for cohesive) to zero shear
    g: float = 0.0            # length of lower soil-resistance zone (cohesive)
    Mmax: float = 0.0         # maximum positive moment
    Mhead: float = 0.0        # head restraint moment (fixed head), >= 0
    Q: float = 0.0            # toe reaction (cohesionless short/intermediate)
    valid: bool = True
    Lcrit: float = 0.0        # cohesive long pile: depth at which M returns to 0
    note: str = ""


@dataclass
class Ultimate:
    """Result of an ultimate-load analysis."""
    soil: str
    head: str
    Pult: float
    mode: str
    f: float
    g: float
    Mmax: float
    Mhead: float
    Q: float
    Lcrit: float
    candidates: Dict[str, Mode] = field(default_factory=dict)
    inputs: Dict[str, float] = field(default_factory=dict)


# --------------------------------------------------------------------------
# cohesive soil (Section A.1.1)
# --------------------------------------------------------------------------
def cohesive_free(cu, b, L, e, My, Mt=0.0) -> Dict[str, Mode]:
    """Free-head pile in cohesive soil: short (A.1-A.5) and long (A.3)."""
    out: Dict[str, Mode] = {}
    lam = L / b - 1.5
    eps = e / b + 1.5
    mt = Mt / (cu * b ** 3)
    # --- short pile (soil failure): x = P / (cu b^2)
    if lam <= 0:
        out["short"] = Mode("short", 0.0, valid=True, note="L <= 1.5 b")
    else:
        x = _quad_pos(1.0 / 36.0, eps + 0.5 * lam, mt - 2.25 * lam ** 2)
        P = x * cu * b ** 2
        f = P / (9.0 * cu * b)
        g = L - 1.5 * b - f
        out["short"] = Mode("short", P, f=f, g=g, Mmax=2.25 * cu * b * g ** 2,
                            valid=g >= -1e-9)
    # --- long pile (plastic hinge): P(e+1.5b+0.5f) + Mt = My
    m = My / (cu * b ** 3)
    x = _quad_pos(1.0 / 18.0, eps, mt - m)
    P = x * cu * b ** 2
    f = P / (9.0 * cu * b)
    g = math.sqrt(My / (2.25 * cu * b))          # lower zone at M = My
    out["long"] = Mode("long", P, f=f, g=g, Mmax=My, Lcrit=1.5 * b + f + g)
    return out


def cohesive_fixed(cu, b, L, My_pos, My_neg=None) -> Dict[str, Mode]:
    """Fixed-head pile in cohesive soil: A.6 (short), A.7-A.10 (intermediate),
    A.11 (long). ``My_neg`` is the head (negative) moment capacity."""
    My_neg = My_pos if My_neg is None else My_neg
    out: Dict[str, Mode] = {}
    lam = L / b - 1.5
    # --- short: translation, A.6
    P = max(9.0 * cu * b * (L - 1.5 * b), 0.0)
    out["short"] = Mode("short", P, f=L - 1.5 * b, Mhead=P * (0.5 * L + 0.75 * b),
                        Mmax=0.0)
    # --- intermediate: hinge at head (My_neg), positive max in the soil
    if lam > 0:
        m = My_neg / (cu * b ** 3)
        x = _quad_pos(1.0 / 36.0, 1.5 + 0.5 * lam, -(m + 2.25 * lam ** 2))
        P = x * cu * b ** 2
        f = P / (9.0 * cu * b)
        g = L - 1.5 * b - f
        out["intermediate"] = Mode("intermediate", P, f=f, g=g, Mhead=My_neg,
                                   Mmax=2.25 * cu * b * g ** 2, valid=g >= -1e-9)
    else:
        out["intermediate"] = Mode("intermediate", 0.0, valid=False)
    # --- long: hinges at head (-My_neg) and at depth f (+My_pos), A.11
    m = (My_pos + My_neg) / (cu * b ** 3)
    x = _quad_pos(1.0 / 18.0, 1.5, -m)
    P = x * cu * b ** 2
    f = P / (9.0 * cu * b)
    g = math.sqrt(My_pos / (2.25 * cu * b))
    out["long"] = Mode("long", P, f=f, g=g, Mhead=My_neg, Mmax=My_pos,
                       Lcrit=1.5 * b + f + g)
    return out


# --------------------------------------------------------------------------
# cohesionless soil (Section A.2.1)
# --------------------------------------------------------------------------
def cohesionless_free(gamma, phi, b, L, e, My, Mt=0.0) -> Dict[str, Mode]:
    """Free-head pile in cohesionless soil: A.14-A.19 (short), A.20 (long)."""
    Kp = rankine_kp(phi)
    K = gamma * b * Kp
    out: Dict[str, Mode] = {}
    # short: moments about the toe, A.14 (with Mt)
    P = max((0.5 * K * L ** 3 - Mt) / (e + L), 0.0)
    f = SQ23 * math.sqrt(P / K)
    Mmax = P * (e + f) - P * f / 3.0 + Mt
    out["short"] = Mode("short", P, f=f, Mmax=Mmax, Q=1.5 * K * L ** 2 - P,
                        valid=f <= L + 1e-9)
    # long: P*e + C_LONG*P*sqrt(P/K) + Mt = My  (A.20)
    P = _bisect_increasing(lambda p: p * e + C_LONG * p * math.sqrt(p / K) + Mt - My,
                           hi_guess=max(My / max(e, 1e-9), 1.0))
    f = SQ23 * math.sqrt(P / K)
    out["long"] = Mode("long", P, f=f, Mmax=My, valid=f <= L + 1e-9)
    return out


def cohesionless_fixed(gamma, phi, b, L, e, My_pos, My_neg=None) -> Dict[str, Mode]:
    """Fixed-head pile in cohesionless soil: A.21 (short), A.22 (intermediate),
    A.24 (long)."""
    My_neg = My_pos if My_neg is None else My_neg
    Kp = rankine_kp(phi)
    K = gamma * b * Kp
    out: Dict[str, Mode] = {}
    P = 1.5 * K * L ** 2
    out["short"] = Mode("short", P, f=L, Mhead=P * 2.0 * L / 3.0)
    P = My_neg / L + 0.5 * K * L ** 2
    Q = K * L ** 2 - My_neg / L
    f = SQ23 * math.sqrt(P / K)
    out["intermediate"] = Mode("intermediate", P, f=f, Q=Q, Mhead=My_neg,
                               Mmax=P * f * 2.0 / 3.0 - My_neg + 0.0,
                               valid=Q >= -1e-9)
    tot = My_pos + My_neg
    P = _bisect_increasing(lambda p: p * e + C_LONG * p * math.sqrt(p / K) - tot,
                           hi_guess=max(tot / max(e, 1e-9), 1.0))
    f = SQ23 * math.sqrt(P / K)
    out["long"] = Mode("long", P, f=f, Mhead=My_neg, Mmax=My_pos,
                       valid=f <= L + 1e-9)
    return out


# --------------------------------------------------------------------------
# dispatcher
# --------------------------------------------------------------------------
def ultimate_lateral_load(soil: Dict, pile: Dict, My: float,
                          My_neg: Optional[float] = None) -> Ultimate:
    """Governing Broms ultimate load.

    soil : {'type': 'cohesive', 'cu'} or {'type': 'cohesionless', 'gamma', 'phi'}
    pile : {'b', 'L', 'e', 'head': 'free'|'fixed', 'Mt' (free head, optional)}
    My   : moment capacity (positive); My_neg for the head of a fixed-head pile.

    The governing load is the minimum over the valid mechanisms (upper-bound
    theorem of limit analysis); it reproduces the transitions between modes
    quoted in the article's worked example.
    """
    b, L, e = pile["b"], pile["L"], pile["e"]
    head = pile.get("head", "free")
    Mt = pile.get("Mt", 0.0) if head == "free" else 0.0
    if soil["type"] == "cohesive":
        cu = soil["cu"]
        cands = (cohesive_free(cu, b, L, e, My, Mt) if head == "free"
                 else cohesive_fixed(cu, b, L, My, My_neg))
    else:
        g_, ph = soil["gamma"], soil["phi"]
        cands = (cohesionless_free(g_, ph, b, L, e, My, Mt) if head == "free"
                 else cohesionless_fixed(g_, ph, b, L, e, My, My_neg))
    valid = [m for m in cands.values() if m.valid]
    gov = min(valid, key=lambda m: m.P)
    return Ultimate(soil=soil["type"], head=head, Pult=gov.P, mode=gov.name,
                    f=gov.f, g=gov.g, Mmax=gov.Mmax, Mhead=gov.Mhead, Q=gov.Q,
                    Lcrit=gov.Lcrit, candidates=cands,
                    inputs={"b": b, "L": L, "e": e, "My": My, "Mt": Mt})


def capacity_vs_length(soil, pile, My, lengths, My_neg=None):
    """Pult(L) for each L in ``lengths`` (the article's 'influence of pile
    length' curves, Sections A.1.1.3, A.1.1.7, A.2.1.3, A.2.1.7)."""
    res = []
    for L in lengths:
        p = dict(pile)
        p["L"] = L
        u = ultimate_lateral_load(soil, p, My, My_neg)
        res.append((L, u.Pult, u.mode))
    return res


# --------------------------------------------------------------------------
# moment at a load below ultimate (Broms moment expressions)
# --------------------------------------------------------------------------
def free_head_moment_at_load(soil, pile, P):
    """Maximum positive moment of a free-head pile under load P <= Pult using
    the Broms moment expressions (A.1/A.3 cohesive, A.19 cohesionless)."""
    b, e = pile["b"], pile["e"]
    Mt = pile.get("Mt", 0.0)
    if soil["type"] == "cohesive":
        f = P / (9.0 * soil["cu"] * b)
        return P * (e + 1.5 * b + 0.5 * f) + Mt, f
    K = soil["gamma"] * b * rankine_kp(soil["phi"])
    f = SQ23 * math.sqrt(P / K)
    return P * (e + f) - P * f / 3.0 + Mt, f


# --------------------------------------------------------------------------
# diagrams at ultimate load (soil resistance, shear, moment)
# --------------------------------------------------------------------------
def diagrams(soil: Dict, pile: Dict, ult: Ultimate, n: int = 240):
    """Soil resistance p(z), shear V(z) and moment M(z) at the ultimate load
    for the governing mode, following Figures A.1, A.2, A.5, A.6, A.7.

    Returns dict(z, p, V, M, z_end, truncated) with lists. p is the soil
    resistance per unit length (positive = opposing P). The toe reaction of
    cohesionless piles is a concentrated force (returned as ``Q`` at ``L``).
    For long cohesionless piles Broms defines the response only down to the
    depth of maximum moment (``truncated`` = True).
    """
    b, L, e = pile["b"], pile["L"], pile["e"]
    head = ult.head
    P = ult.Pult
    Mt = pile.get("Mt", 0.0) if head == "free" else 0.0
    segs: List[tuple] = []          # (z0, z1, p0, p1)
    points: List[tuple] = []        # (z, Q) same direction as P
    z_end = L
    M_top = None
    truncated = False
    if ult.soil == "cohesive":
        cu = soil["cu"]
        q = 9.0 * cu * b
        z0 = 1.5 * b
        if head == "fixed" and ult.mode == "short":
            segs = [(z0, L, q, q)]
        else:
            f, g = ult.f, ult.g
            if ult.mode == "long":
                z_end = min(L, 1.5 * b + f + g)
                gg = z_end - 1.5 * b - f
            else:
                gg = g
            zr = z0 + f + gg / 2.0
            segs = [(z0, zr, q, q), (zr, z0 + f + gg, -q, -q)]
            z_end = z0 + f + gg
    else:
        K = soil["gamma"] * b * rankine_kp(soil["phi"])
        slope = 3.0 * K                      # dp/dz = 3 gamma b Kp
        if ult.mode == "long":
            z_end = ult.f
            segs = [(0.0, z_end, 0.0, slope * z_end)]
            truncated = True
            M_top = (P * e + Mt) if head == "free" else (P * e - ult.Mhead)
        else:
            segs = [(0.0, L, 0.0, slope * L)]
            if ult.mode == "intermediate" or (head == "free" and ult.mode == "short"):
                points = [(L, ult.Q)]
    zs = set(round(z, 12) for z in (0.0, z_end))
    for s in segs:
        zs.update((round(s[0], 12), round(s[1], 12)))
    zs.update(round(z_end * i / n, 12) for i in range(n + 1))
    zs = sorted(z for z in zs if 0.0 <= z <= z_end + 1e-12)

    def int_p(z):
        tot = 0.0
        for z0_, z1_, p0, p1 in segs:
            hi = min(z, z1_)
            if hi <= z0_:
                continue
            slope_ = (p1 - p0) / (z1_ - z0_)
            pa = p0
            pb = p0 + slope_ * (hi - z0_)
            tot += 0.5 * (pa + pb) * (hi - z0_)
        return tot

    def p_at(z):
        for z0_, z1_, p0, p1 in segs:
            if z0_ <= z <= z1_:
                return p0 + (p1 - p0) * (z - z0_) / (z1_ - z0_)
        return 0.0

    V = [P - int_p(z) for z in zs]
    C = [0.0]
    for i in range(1, len(zs)):
        C.append(C[-1] + 0.5 * (V[i] + V[i - 1]) * (zs[i] - zs[i - 1]))
    if M_top is None:
        M = [c - C[-1] for c in C]            # M(z_end) = 0
    else:
        M = [M_top + c for c in C]
    p = [p_at(z) for z in zs]
    Q_end = sum(q_ for (zq, q_) in points)
    return {"z": zs, "p": p, "V": V, "M": M, "z_end": z_end, "Q": Q_end,
            "truncated": truncated, "M_ground": M[0]}

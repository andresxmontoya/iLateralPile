"""ASCE 7-22 basic load combinations for the lateral design load.

Section 2.3.1 (strength design / LRFD) and Section 2.4.1 (allowable stress
design) - only the load types that produce a lateral action on a pile head are
included: D, L, Lr, S, R, W (strength-level wind), E (seismic).

Each lateral component is an algebraic value (kip or kN) in the same global
direction; W and E are reversible, so the demand is evaluated with both signs
and the maximum absolute value is retained.

IMPORTANT: this is a convenience helper. The governing combinations of a real
project come from the project criteria, the applicable building code and its
amendments; E must already include any redundancy / overstrength factors.
"""
from __future__ import annotations

from itertools import product
from typing import Dict, List


def _roof(loads):  # (Lr or S or R) -> the one with the largest effect
    return max((loads.get("Lr", 0.0), loads.get("S", 0.0), loads.get("R", 0.0)),
               key=abs)


def lrfd_combinations(loads: Dict[str, float]) -> List[Dict]:
    D, L = loads.get("D", 0.0), loads.get("L", 0.0)
    S = loads.get("S", 0.0)
    W, E = loads.get("W", 0.0), loads.get("E", 0.0)
    ro = _roof(loads)
    rows = []
    for sw, se in product((1.0, -1.0), (1.0, -1.0)):
        w, e = sw * W, se * E
        rows += [
            ("1.4D", 1.4 * D),
            ("1.2D + 1.6L + 0.5(Lr|S|R)", 1.2 * D + 1.6 * L + 0.5 * ro),
            ("1.2D + 1.6(Lr|S|R) + 0.5W", 1.2 * D + 1.6 * ro + 0.5 * w),
            ("1.2D + 1.6(Lr|S|R) + L", 1.2 * D + 1.6 * ro + L),
            ("1.2D + 1.0W + L + 0.5(Lr|S|R)", 1.2 * D + w + L + 0.5 * ro),
            ("1.2D + 1.0E + L + 0.2S", 1.2 * D + e + L + 0.2 * S),
            ("0.9D + 1.0W", 0.9 * D + w),
            ("0.9D + 1.0E", 0.9 * D + e),
        ]
    return _best(rows)


def asd_combinations(loads: Dict[str, float]) -> List[Dict]:
    D, L = loads.get("D", 0.0), loads.get("L", 0.0)
    S = loads.get("S", 0.0)
    W, E = loads.get("W", 0.0), loads.get("E", 0.0)
    ro = _roof(loads)
    rows = []
    for sw, se in product((1.0, -1.0), (1.0, -1.0)):
        w, e = sw * W, se * E
        rows += [
            ("D", D),
            ("D + L", D + L),
            ("D + (Lr|S|R)", D + ro),
            ("D + 0.75L + 0.75(Lr|S|R)", D + 0.75 * L + 0.75 * ro),
            ("D + 0.6W", D + 0.6 * w),
            ("D + 0.7E", D + 0.7 * e),
            ("D + 0.75L + 0.75(0.6W) + 0.75(Lr|S|R)", D + 0.75 * L + 0.45 * w + 0.75 * ro),
            ("D + 0.75L + 0.75(0.7E) + 0.75S", D + 0.75 * L + 0.525 * e + 0.75 * S),
            ("0.6D + 0.6W", 0.6 * D + 0.6 * w),
            ("0.6D + 0.7E", 0.6 * D + 0.7 * e),
        ]
    return _best(rows)


def _best(rows):
    best: Dict[str, float] = {}
    for name, val in rows:
        if name not in best or abs(val) > abs(best[name]):
            best[name] = val
    out = [{"combo": k, "value": v} for k, v in best.items()]
    out.sort(key=lambda r: -abs(r["value"]))
    return out


def governing(loads: Dict[str, float]) -> Dict:
    lr = lrfd_combinations(loads)
    ad = asd_combinations(loads)
    return {"Pu": abs(lr[0]["value"]), "Pu_combo": lr[0]["combo"],
            "Pa": abs(ad[0]["value"]), "Pa_combo": ad[0]["combo"],
            "lrfd": lr, "asd": ad}

"""High-level analysis: Broms ultimate load + U.S.-practice design checks.

Everything here is SI (kN, m, kPa, kN/m3). The web app and the CLI convert
from/to U.S. customary units at the boundary.

Input schema (dict)::

    {
      "soil":  {"type": "cohesive", "cu": 47.9}
               | {"type": "cohesionless", "gamma": 8.64, "phi": 34},
      "pile":  {"b": 0.305, "L": 2.44, "e": 0.61, "head": "free"|"fixed", "Mt": 0},
      "section": {"kind": "custom", "My": 430, "My_neg": null, "EI": 36000}
               | {"kind": "pipe", "D": 0.305, "t": 0.019, "Fy": 275790,
                  "corrosion": 0, "P_axial": 0}
               | {"kind": "rc", "D": 0.9, "cover": 0.075, "d_spiral": 0.0127,
                  "n_bars": 12, "d_bar": 0.0286, "fc": 27580, "fy": 413685,
                  "P_axial": 0, "spiral": true, "EI_factor": 0.5},
      "stiffness": {"kh": 20000, "nh": 8000, "reduction": 1.0},
      "design": {"Pa": 20, "Pu": 30, "FS": 2.5, "phi_R": 0.6,
                 "Omega_b": 1.67, "phi_b": 0.9, "y_allow": 0.0127}
    }
"""
from __future__ import annotations

import math
from typing import Dict

from . import beam
from .broms import (diagrams, free_head_moment_at_load, rankine_kp,
                    ultimate_lateral_load)
from .sections import flexure_with_axial, rc_circular, rc_square, steel_pipe


def section_properties(sec: Dict) -> Dict:
    kind = sec.get("kind", "custom")
    if kind == "custom":
        My = sec["My"]
        return {"kind": kind, "Mn": My, "My_eff": My,
                "My_neg_eff": sec.get("My_neg") or My, "EI": sec.get("EI"),
                "D": None, "phi_b": None, "notes": []}
    if kind == "pipe":
        sp = steel_pipe(sec["D"], sec["t"], sec["Fy"], sec.get("E", 200e6),
                        sec.get("corrosion", 0.0))
        Pr = sec.get("P_axial", 0.0)
        Mn_eff = flexure_with_axial(sp["Mn"], Pr, sp["Py"]) if Pr else sp["Mn"]
        notes = []
        if sp["class"] != "compact":
            notes.append("Pipe is %s for flexure (D/t = %.1f > %.1f): Mn < Mp, "
                         "AISC 360-22 F8." % (sp["class"], sp["lambda"], sp["lambda_p"]))
        return {"kind": kind, "Mn": sp["Mn"], "My_eff": Mn_eff, "My_neg_eff": Mn_eff,
                "EI": sp["EI"], "D": sp["D"], "phi_b": 0.90, "section": sp,
                "notes": notes}
    if kind == "rc":
        r = rc_circular(sec["D"], sec["cover"], sec["d_spiral"], sec["n_bars"],
                        sec["d_bar"], sec["fc"], sec["fy"], sec.get("P_axial", 0.0),
                        spiral=sec.get("spiral", True))
        EI = sec.get("EI_factor", 0.5) * r.get("Ec", 0.0) * r.get("Ig", 0.0)
        return {"kind": kind, "Mn": r["Mn"], "My_eff": r["Mn"], "My_neg_eff": r["Mn"],
                "EI": EI, "D": sec["D"], "phi_b": r["phi"], "section": r,
                "notes": [] if r["ok"] else ["Axial load outside the section's "
                                             "strength range: Mn = 0."]}
    if kind == "rcsq":
        r = rc_square(sec["B"], sec["cover"], sec["d_tie"], sec["n_bars"], sec["d_bar"],
                      sec["fc"], sec["fy"], sec.get("P_axial", 0.0), spiral=False)
        EI = sec.get("EI_factor", 0.5) * r["Ec"] * r["Ig"]
        return {"kind": kind, "Mn": r["Mn"], "My_eff": r["Mn"], "My_neg_eff": r["Mn"],
                "EI": EI, "D": sec["B"], "phi_b": r["phi"], "section": r,
                "notes": [] if r["ok"] else ["Axial load outside the section's strength range: Mn = 0."]}
    raise ValueError("unknown section kind %r" % kind)


def _check(cid, label, demand, capacity, unit, basis, ok_if_le=True):
    ratio = demand / capacity if capacity else float("inf")
    return {"id": cid, "label": label, "demand": demand, "capacity": capacity,
            "unit": unit, "ratio": ratio, "ok": ratio <= 1.0 + 1e-9, "basis": basis}


def analyze(inp: Dict) -> Dict:
    soil, pile = inp["soil"], dict(inp["pile"])
    sec = section_properties(inp["section"])
    if sec["D"]:
        pile["b"] = sec["D"]
    pile.setdefault("head", "free")
    pile.setdefault("Mt", 0.0)
    des = inp.get("design", {}) or {}
    stf = inp.get("stiffness", {}) or {}
    warnings = list(sec["notes"])

    My, My_neg = sec["My_eff"], sec["My_neg_eff"]
    ult = ultimate_lateral_load(soil, pile, My, My_neg)
    out: Dict = {"section": {k: v for k, v in sec.items() if k != "section"},
                 "pile": pile}
    out["ultimate"] = {
        "Pult": ult.Pult, "mode": ult.mode, "f": ult.f, "g": ult.g,
        "Mmax": ult.Mmax, "Mhead": ult.Mhead, "Q": ult.Q, "Lcrit": ult.Lcrit,
        "candidates": {k: {"P": m.P, "valid": m.valid} for k, m in ult.candidates.items()},
    }
    if soil["type"] == "cohesionless":
        out["ultimate"]["Kp"] = rankine_kp(soil["phi"])

    # -------- elastic service model (needs EI and a subgrade modulus) ----------
    kind = "constant" if soil["type"] == "cohesive" else "linear"
    k = stf.get("kh" if kind == "constant" else "nh")
    red = stf.get("reduction", 1.0) or 1.0
    EI = sec.get("EI")
    serv = None
    if k and EI:
        serv = dict(EI=EI, kind=kind, k=k * red)

    def service(P):
        r = beam.service_response(EI, pile["L"], pile["e"], pile["b"], kind=kind,
                                  k=k * red, head=pile["head"], P=P,
                                  Mt=pile.get("Mt", 0.0))
        return r

    checks = []
    FS = des.get("FS", 2.5)
    phiR = des.get("phi_R", 0.6)
    Om = des.get("Omega_b", 1.67)
    phib = des.get("phi_b") or sec.get("phi_b") or 0.9
    Mn = sec["My_eff"]

    def moment_at(P):
        if pile["head"] == "free":
            return free_head_moment_at_load(soil, pile, P)[0], "Broms moment expression"
        if serv:
            r = service(P)
            return float(abs(r["M"]).max()), "elastic Winkler model"
        return None, ""

    Pa = des.get("Pa")
    if Pa:
        checks.append(_check("asd_cap", "ASD  lateral capacity: Pa <= Pult / FS",
                             Pa, ult.Pult / FS, "force", "FS = %.2f" % FS))
        m, how = moment_at(Pa)
        if m is not None and Mn:
            checks.append(_check("asd_mom", "ASD  pile moment: Mmax <= Mn / Omega",
                                 m, Mn / Om, "moment", "Omega = %.2f; %s" % (Om, how)))
        if serv:
            r = service(Pa)
            out["service"] = {"P": Pa, "y_ground": r["y_ground"], "y_head": r["y_head"],
                              "theta_ground": r["theta_ground"],
                              "M_max": float(abs(r["M"]).max()),
                              "z": r["z"].tolist(), "y": r["y"].tolist(),
                              "M": r["M"].tolist(), "V": r["V"].tolist(),
                              "p": r["p"].tolist()}
            ya = des.get("y_allow")
            if ya:
                checks.append(_check("defl", "Service deflection at head <= allowable",
                                     abs(r["y_head"]), ya, "length",
                                     "elastic Winkler model, reduction = %.2f" % red))
        if Pa > 0.5 * ult.Pult:
            warnings.append("Pa exceeds Pult/2: the elastic subgrade-reaction model "
                            "is only valid up to 1/3 - 1/2 of the ultimate load "
                            "(Broms, A.1.2).")
    Pu = des.get("Pu")
    if Pu:
        checks.append(_check("lrfd_cap", "LRFD  lateral capacity: Pu <= phi_R * Pult",
                             Pu, phiR * ult.Pult, "force", "phi_R = %.2f" % phiR))
        m, how = moment_at(Pu)
        if m is not None and Mn:
            checks.append(_check("lrfd_mom", "LRFD  pile moment: Mu <= phi_b * Mn",
                                 m, phib * Mn, "moment", "phi_b = %.2f; %s" % (phib, how)))
    out["checks"] = checks
    out["warnings"] = warnings
    out["diagrams"] = diagrams(soil, pile, ult)
    return out

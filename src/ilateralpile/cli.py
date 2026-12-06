"""Command line: ``ilateralpile example`` and ``ilateralpile run input.json``."""
from __future__ import annotations

import argparse
import json
import sys

from . import __version__
from .design import analyze
from .units import KIP, KIPFT, FT, IN, inputs_us_to_si

EXAMPLE_SI = {
    "units": "SI",
    "soil": {"type": "cohesive", "cu": 47.9},
    "pile": {"b": 0.305, "L": 6.0, "e": 0.61, "head": "free"},
    "section": {"kind": "pipe", "D": 0.305, "t": 0.019, "Fy": 276000.0},
    "stiffness": {"kh": 25000.0},
    "design": {"Pa": 60.0, "Pu": 90.0, "FS": 2.5, "phi_R": 0.6, "y_allow": 0.0127},
}

EXAMPLE_US = {
    "units": "US",
    "soil": {"type": "cohesionless", "gamma_pcf": 57.0, "phi_deg": 34.0},
    "pile": {"L_ft": 30.0, "e_ft": 2.0, "head": "free"},
    "section": {"kind": "pipe", "D_in": 16.0, "t_in": 0.5, "Fy_ksi": 45.0},
    "stiffness": {"nh_pci": 14.0},
    "design": {"Pa_kip": 12.0, "Pu_kip": 18.0, "FS": 2.5, "phi_R": 0.6,
               "y_allow_in": 0.5},
}


def _fmt(res, us):
    fk, fm, fl = (1 / KIP, 1 / KIPFT, 1 / FT) if us else (1.0, 1.0, 1.0)
    uk, um, ul = ("kip", "kip-ft", "ft") if us else ("kN", "kN-m", "m")
    ul_s = "in" if us else "mm"
    ys = (1 / IN) if us else 1000.0
    u = res["ultimate"]
    lines = [
        "iLateralPile %s - Broms (1964) single pile under lateral load" % __version__,
        "-" * 64,
        "Pult = %.1f %s   (governing mode: %s)" % (u["Pult"] * fk, uk, u["mode"]),
        "Mmax = %.1f %s   f = %.2f %s   g = %.2f %s" % (
            u["Mmax"] * fm, um, u["f"] * fl, ul, u["g"] * fl, ul),
    ]
    for k, v in u["candidates"].items():
        lines.append("   mode %-12s P = %9.1f %s %s" % (
            k, v["P"] * fk, uk, "" if v["valid"] else "(not valid)"))
    if "service" in res:
        s = res["service"]
        lines.append("Service (Pa = %.1f %s): head deflection %.3f %s, groundline %.3f %s, "
                     "Mmax %.1f %s" % (s["P"] * fk, uk, abs(s["y_head"]) * ys, ul_s,
                                       abs(s["y_ground"]) * ys, ul_s, s["M_max"] * fm, um))
    lines.append("")
    for c in res["checks"]:
        sc = {"force": fk, "moment": fm, "length": ys}[c["unit"]]
        un = {"force": uk, "moment": um, "length": ul_s}[c["unit"]]
        lines.append("[%s] %-58s %9.2f / %9.2f %s  = %.2f" % (
            "OK " if c["ok"] else "NG ", c["label"], c["demand"] * sc, c["capacity"] * sc,
            un, c["ratio"]))
    for w in res["warnings"]:
        lines.append("WARNING: " + w)
    return "\n".join(lines)


def main(argv=None):
    ap = argparse.ArgumentParser(prog="ilateralpile")
    sub = ap.add_subparsers(dest="cmd", required=True)
    ex = sub.add_parser("example", help="print an example input file")
    ex.add_argument("--units", choices=["SI", "US"], default="US")
    rn = sub.add_parser("run", help="analyse an input file")
    rn.add_argument("file")
    rn.add_argument("--json", action="store_true", help="dump full results as JSON (SI)")
    a = ap.parse_args(argv)
    if a.cmd == "example":
        print(json.dumps(EXAMPLE_US if a.units == "US" else EXAMPLE_SI, indent=2))
        return 0
    with open(a.file) as fh:
        inp = json.load(fh)
    us = str(inp.get("units", "SI")).upper() == "US"
    res = analyze(inputs_us_to_si(inp) if us else inp)
    if a.json:
        json.dump(res, sys.stdout, indent=1, default=float)
    else:
        print(_fmt(res, us))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

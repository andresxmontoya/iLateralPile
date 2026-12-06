"""U.S. customary <-> SI conversion for the user-facing input/output.

Internal calculations are SI (kN, m, kPa, kN/m3). Conventions of the
"US" input set (what a U.S. geotechnical report quotes):

====================  ============  ======
quantity              U.S. unit     key
====================  ============  ======
length (L, e)         ft            ft
diameter / thickness  in            in
undrained strength    psf           psf
unit weight           pcf           pcf
subgrade modulus      pci           pci
steel / concrete      ksi           ksi
force                 kip           kip
moment                kip-ft        kipft
====================  ============  ======
"""
FT = 0.3048
IN = 0.0254
KIP = 4.4482216152605
KIPFT = KIP * FT
PSF = 0.047880258889
PCF = 0.157087460
PCI = 271.447361                    # lb/in3 -> kN/m3
KSI = 6894.757293168                # -> kPa
KIPFT2 = KIP * FT * FT              # kip-ft2 -> kN-m2

# factors: SI_value = factor * US_value
FACTORS = {"ft": FT, "in": IN, "psf": PSF, "pcf": PCF, "pci": PCI, "ksi": KSI,
           "kip": KIP, "kipft": KIPFT, "kipft2": KIPFT2, "psi": 6.894757293168}


def to_si(value, unit):
    return None if value is None else value * FACTORS[unit]


def from_si(value, unit):
    return None if value is None else value / FACTORS[unit]


def inputs_us_to_si(us: dict) -> dict:
    """Convert a user-friendly U.S. customary input dict to the SI schema."""
    s = us["soil"]
    if s["type"] == "cohesive":
        soil = {"type": "cohesive", "cu": to_si(s["cu_psf"], "psf")}
    else:
        soil = {"type": "cohesionless", "gamma": to_si(s["gamma_pcf"], "pcf"),
                "phi": s["phi_deg"]}
    p = us["pile"]
    pile = {"b": to_si(p.get("b_in", 12.0), "in"), "L": to_si(p["L_ft"], "ft"),
            "e": to_si(p.get("e_ft", 0.0), "ft"), "head": p.get("head", "free"),
            "Mt": to_si(p.get("Mt_kipft", 0.0), "kipft")}
    sc = us["section"]
    kind = sc.get("kind", "custom")
    if kind == "pipe":
        section = {"kind": "pipe", "D": to_si(sc["D_in"], "in"),
                   "t": to_si(sc["t_in"], "in"), "Fy": to_si(sc["Fy_ksi"], "ksi"),
                   "corrosion": to_si(sc.get("corrosion_in", 0.0), "in"),
                   "P_axial": to_si(sc.get("P_axial_kip", 0.0), "kip")}
    elif kind == "rc":
        section = {"kind": "rc", "D": to_si(sc["D_in"], "in"),
                   "cover": to_si(sc["cover_in"], "in"),
                   "d_spiral": to_si(sc["d_spiral_in"], "in"), "n_bars": sc["n_bars"],
                   "d_bar": to_si(sc["d_bar_in"], "in"), "fc": to_si(sc["fc_ksi"], "ksi"),
                   "fy": to_si(sc["fy_ksi"], "ksi"),
                   "P_axial": to_si(sc.get("P_axial_kip", 0.0), "kip"),
                   "spiral": sc.get("spiral", True),
                   "EI_factor": sc.get("EI_factor", 0.5)}
    else:
        section = {"kind": "custom", "My": to_si(sc["My_kipft"], "kipft"),
                   "My_neg": to_si(sc.get("My_neg_kipft"), "kipft"),
                   "EI": to_si(sc.get("EI_kipft2"), "kipft2")}
    st = us.get("stiffness", {})
    stiff = {"kh": to_si(st.get("kh_pci"), "pci"), "nh": to_si(st.get("nh_pci"), "pci"),
             "reduction": st.get("reduction", 1.0)}
    d = us.get("design", {})
    design = {"Pa": to_si(d.get("Pa_kip"), "kip"), "Pu": to_si(d.get("Pu_kip"), "kip"),
              "FS": d.get("FS", 2.5), "phi_R": d.get("phi_R", 0.6),
              "Omega_b": d.get("Omega_b", 1.67), "phi_b": d.get("phi_b"),
              "y_allow": to_si(d.get("y_allow_in"), "in")}
    return {"soil": soil, "pile": pile, "section": section, "stiffness": stiff,
            "design": design}

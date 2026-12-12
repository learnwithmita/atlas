#!/usr/bin/env python3
"""Topic 2 - The Particulate Nature of Matter summary sheet, A4-print-safe.

Two A4 pages (1000 x 1414). All diagrams drawn as clean vector, styled to match
the other summary sheets: white cards on #f7f9f7, single indigo accent (#2f6249),
indigo-tint info boxes, yellow only for an exam-catch.

Page 1: kinetic particle theory - the three states (particle diagrams), changing
state, and diffusion. Page 2: atomic structure - inside the atom, proton/nucleon
number and nuclide notation, isotopes, and counting protons/neutrons/electrons.
"""
import math
import os

ROOT = "/Users/ramita/Desktop/atlas"
IND = "#2f6249"
INK = "#1d2430"
GREY = "#5e6673"
TINT = "#e8efe9"
YEL = "#fff3bf"
YINK = "#6b5300"
PAGE_W, PAGE_H = 1000, 1414


def txt(x, y, s, size=14, w="500", fill=INK, anchor="start", ls=0):
    extra = f' letter-spacing="{ls}"' if ls else ""
    return (f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{w}" '
            f'fill="{fill}" text-anchor="{anchor}"{extra}>{s}</text>')


def card(x, y, w, h, title, sub=""):
    s = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="20" class="card"/>'
    s += f'<rect x="{x}" y="{y}" width="6" height="{h}" rx="3" fill="{IND}"/>'
    s += f'<text x="{x+30}" y="{y+40}" class="sect">{title}</text>'
    if sub:
        s += f'<text x="{x+30}" y="{y+62}" class="sub">{sub}</text>'
    return s


def infobox(x, y, w, s, h=28, bg=TINT, fill="#244c39", size=13):
    out = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{bg}"/>'
    out += f'<text x="{x+14}" y="{y+h/2+4.5}" font-size="{size}" font-weight="700" fill="{fill}">{s}</text>'
    return out


def trow(x, y, cells, widths, bold=False, head=False):
    s = ''
    cx = x
    fw = "800" if (bold or head) else "500"
    col = GREY if head else INK
    for c, w in zip(cells, widths):
        s += f'<text x="{cx}" y="{y}" font-size="13" font-weight="{fw}" fill="{col}">{c}</text>'
        cx += w
    return s


def particle(cx, cy, r=11):
    return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{IND}" stroke="#1f4d37" stroke-width="1.2"/>'


def state_box(ox, oy, w, h, kind, label):
    """A framed box of particles for one state."""
    s = f'<rect x="{ox}" y="{oy}" width="{w}" height="{h}" rx="12" fill="#ffffff" stroke="#e4e8f1" stroke-width="1.6"/>'
    if kind == "solid":
        # neat 4x4 touching grid
        r = 11
        for i in range(4):
            for j in range(4):
                s += particle(ox + 34 + j * 26, oy + 32 + i * 26, r)
    elif kind == "liquid":
        # close but irregular
        import random
        random.seed(7)
        pts = [(40, 40), (70, 34), (100, 44), (128, 36), (52, 68), (84, 72),
               (116, 64), (140, 74), (44, 98), (76, 100), (108, 96), (134, 104)]
        for (px, py) in pts:
            s += particle(ox + px, oy + py, 11)
    else:  # gas
        pts = [(40, 40), (120, 32), (80, 78), (150, 90), (38, 110), (110, 120)]
        for (px, py) in pts:
            s += particle(ox + px, oy + py, 11)
    s += txt(ox + w / 2, oy + h + 24, label, 15, "800", INK, "middle")
    return s


def atom(ox, oy):
    """Simple atom: nucleus (protons + neutrons) and two electron shells."""
    cx, cy = ox + 150, oy + 150
    s = ''
    # shells
    for rr in (78, 128):
        s += f'<circle cx="{cx}" cy="{cy}" r="{rr}" fill="none" stroke="{GREY}" stroke-width="1.6"/>'
    # electrons on shells
    for ang in (90, 270):
        ex = cx + 78 * math.cos(math.radians(ang))
        ey = cy - 78 * math.sin(math.radians(ang))
        s += f'<circle cx="{ex:.0f}" cy="{ey:.0f}" r="8" fill="#ffffff" stroke="{IND}" stroke-width="3"/>'
    for ang in (30, 150, 210, 330):
        ex = cx + 128 * math.cos(math.radians(ang))
        ey = cy - 128 * math.sin(math.radians(ang))
        s += f'<circle cx="{ex:.0f}" cy="{ey:.0f}" r="8" fill="#ffffff" stroke="{IND}" stroke-width="3"/>'
    # nucleus cluster: carbon-12, so 6 protons and 6 neutrons to match the 6 electrons
    spots = [(-22, -30), (0, -30), (22, -30),
             (-33, -10), (-11, -10), (11, -10), (33, -10),
             (-22, 10), (0, 10), (22, 10), (-11, 30), (11, 30)]
    for i, (dx, dy) in enumerate(spots):
        lab = "+" if i in (0, 2, 4, 6, 8, 10) else "0"
        col = IND if lab == "+" else "#9aa0b4"
        s += f'<circle cx="{cx+dx}" cy="{cy+dy}" r="11" fill="{col}"/>'
        s += txt(cx + dx, cy + dy + 5, lab, 13, "800", "#ffffff", "middle")
    return s


def page_frame(body):
    return f'''<svg viewBox="0 0 {PAGE_W} {PAGE_H}" xmlns="http://www.w3.org/2000/svg" font-family="Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif">
<defs>
 <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="6" flood-color="#1d2430" flood-opacity="0.08"/></filter>
 <style>
  .card{{fill:#ffffff;stroke:#e7e7ee;stroke-width:1.2;filter:url(#soft)}}
  .sect{{font-size:22px;font-weight:800;fill:#1d2430}}
  .sub{{font-size:12.5px;font-weight:700;fill:#5e6673;letter-spacing:1px}}
 </style>
</defs>
<rect width="{PAGE_W}" height="{PAGE_H}" fill="#f7f9f7"/>
{body}
</svg>'''


# ============================ PAGE 1 ============================
p1 = f'''
<text x="40" y="66" font-size="34" font-weight="800" fill="{INK}">The Particulate Nature of Matter</text>
<rect x="40" y="82" width="246" height="30" rx="15" fill="{TINT}"/>
<text x="56" y="103" font-size="13.5" font-weight="700" fill="{IND}" letter-spacing="1.4">CHEMISTRY · AT A GLANCE</text>
<text x="960" y="70" text-anchor="end" font-size="15" font-weight="600" fill="{GREY}">G3 Chemistry · summary · 1 of 2</text>

{card(40,140,920,470,"The three states of matter","ARRANGEMENT · MOVEMENT · FORCES")}
{state_box(70,216,180,152,"solid","Solid")}
{state_box(410,216,180,152,"liquid","Liquid")}
{state_box(750,216,180,152,"gas","Gas")}
{trow(70,430,["State","Arrangement","Movement","Shape / volume"],[150,250,240,230],head=True)}
<line x1="70" y1="440" x2="930" y2="440" stroke="#e4e8f1" stroke-width="1.4"/>
{trow(70,468,["Solid","closely packed, regular","vibrate in place","fixed / fixed"],[150,250,240,230],bold=True)}
{trow(70,498,["Liquid","close, irregular","slide past","none / fixed"],[150,250,240,230],bold=True)}
{trow(70,528,["Gas","far apart, random","fast, all directions","none / none"],[150,250,240,230],bold=True)}
{infobox(70,556,860,"Heating gives particles kinetic energy to overcome the forces of attraction; during melting/boiling the temperature stays constant.",38,TINT,"#244c39",11.6)}

{card(40,632,920,250,"Changing state","ON HEATING AND COOLING")}
{txt(84,722,"Melting", 15, "800", INK)}{txt(84,742,"solid to liquid", 12.5, "500", GREY)}
{txt(300,722,"Boiling / evaporation", 15, "800", INK)}{txt(300,742,"liquid to gas", 12.5, "500", GREY)}
{txt(600,722,"Sublimation", 15, "800", INK)}{txt(600,742,"solid straight to gas", 12.5, "500", GREY)}
{txt(84,786,"Freezing", 15, "800", INK)}{txt(84,806,"liquid to solid", 12.5, "500", GREY)}
{txt(300,786,"Condensation", 15, "800", INK)}{txt(300,806,"gas to liquid", 12.5, "500", GREY)}
{infobox(70,836,860,"Lighter particles (lower molecular mass) diffuse faster; higher temperature = faster diffusion.",30,YEL,YINK,13)}

{card(40,904,920,466,"Diffusion","PARTICLES SPREAD FROM HIGH TO LOW CONCENTRATION")}
{txt(84,1000,"What it is", 15, "800", INK)}
{txt(84,1026,"Movement of particles from a region of higher concentration to lower", 13, "500", GREY)}
{txt(84,1048,"concentration until evenly spread. Happens in liquids and gases.", 13, "500", GREY)}
{txt(84,1098,"Evidence", 15, "800", INK)}
{txt(84,1124,"Shows particles are moving on their own and have spaces between them.", 13, "500", GREY)}
{txt(84,1174,"Everyday examples", 15, "800", INK)}
{txt(84,1200,"Smell of perfume / cooking spreading (gas); tea or coffee colour", 13, "500", GREY)}
{txt(84,1222,"spreading through water (liquid).", 13, "500", GREY)}
{infobox(70,1268,860,"Ammonia (Mr 17) diffuses faster than HCl (Mr 36.5): the white ring forms nearer the HCl end.",34,TINT,"#244c39",12.5)}
'''

# ============================ PAGE 2 ============================
p2 = f'''
<text x="40" y="52" font-size="20" font-weight="800" fill="{INK}">The Particulate Nature of Matter</text>
<text x="960" y="52" text-anchor="end" font-size="15" font-weight="600" fill="{GREY}">G3 Chemistry · summary · 2 of 2</text>

{card(40,70,920,440,"Inside the atom","NUCLEUS + SHELLS")}
<g transform="translate(200 256) scale(0.78) translate(-220 -270)">{atom(70,120)}</g>
<text x="420" y="175" font-size="14" font-weight="800" fill="{INK}">Nucleus</text>
<text x="420" y="196" font-size="12.5" fill="{GREY}">protons (+) and neutrons (0); almost all the mass</text>
<text x="420" y="236" font-size="14" font-weight="800" fill="{INK}">Shells (energy levels)</text>
<text x="420" y="257" font-size="12.5" fill="{GREY}">electrons; first shell holds 2, next shells 8</text>
<text x="420" y="297" font-size="14" font-weight="800" fill="{INK}">Neutral atom</text>
<text x="420" y="318" font-size="12.5" fill="{GREY}">number of protons = number of electrons</text>
{trow(70,392,["Particle","Relative charge","Relative mass","Where"],[220,220,220,180],head=True)}
<line x1="70" y1="402" x2="930" y2="402" stroke="#e4e8f1" stroke-width="1.4"/>
{trow(70,430,["Proton","+1","1","nucleus"],[220,220,220,180],bold=True)}
{trow(70,458,["Neutron","0","1","nucleus"],[220,220,220,180],bold=True)}
{trow(70,486,["Electron","-1","1/1840 (~0)","shells"],[220,220,220,180],bold=True)}

{card(40,526,920,266,"Proton and nucleon number","AND NUCLIDE NOTATION")}
{txt(84,628,"Proton (atomic) number", 15, "800", INK)}
{txt(84,650,"number of protons in the nucleus (identifies the element)", 13, "500", GREY)}
{txt(84,688,"Nucleon (mass) number", 15, "800", INK)}
{txt(84,710,"total number of protons + neutrons", 13, "500", GREY)}
<text x="760" y="662" font-size="46" font-weight="800" fill="{INK}">C</text>
<text x="750" y="637" font-size="22" font-weight="700" fill="{INK}" text-anchor="end">12</text>
<text x="750" y="667" font-size="22" font-weight="700" fill="{INK}" text-anchor="end">6</text>
<text x="930" y="702" text-anchor="end" font-size="12" fill="{GREY}">nucleon number (top), proton number (bottom)</text>
{infobox(70,738,860,"Number of neutrons = nucleon number - proton number.",34,YEL,YINK,13)}

{card(40,808,920,178,"Isotopes","SAME ELEMENT, DIFFERENT NEUTRONS")}
{txt(84,904,"Atoms of the same element (same proton number) with different numbers of", 13.5, "500", GREY)}
{txt(84,924,"neutrons (different nucleon numbers).", 13.5, "500", GREY)}
{infobox(70,940,860,"Same number of electrons = same chemical properties. e.g. chlorine-35 and chlorine-37.",34,TINT,"#244c39",12.5)}

{card(40,1002,920,396,"Counting protons, neutrons, electrons","FROM PROTON AND NUCLEON NUMBERS")}
{txt(84,1106,"For a neutral atom", 15, "800", INK)}
{txt(84,1130,"protons = proton number   ·   electrons = protons   ·   neutrons = nucleon - proton", 13, "500", GREY)}
{txt(84,1176,"For an ion (only electrons change)", 15, "800", INK)}
{txt(84,1200,"positive ion: electrons = protons - charge (lost electrons)", 13, "500", GREY)}
{txt(84,1220,"negative ion: electrons = protons + charge (gained electrons)", 13, "500", GREY)}
{txt(84,1240,"protons and neutrons stay the same as in the atom", 13, "500", GREY)}
{infobox(70,1274,860,"Worked example: Mg(2+), nucleon 24, proton 12: 12 protons, 12 neutrons, 10 electrons (12 minus 2).",34,TINT,"#244c39",12.5)}
{infobox(70,1326,860,"Exam catch: for an ion, change only the electrons by the charge - never the protons or neutrons.",40,YEL,YINK,13)}
'''

os.makedirs(os.path.join(ROOT, "docs/guides"), exist_ok=True)
open(os.path.join(ROOT, "docs/guides/particulate-summary-p1.svg"), "w").write(page_frame(p1))
open(os.path.join(ROOT, "docs/guides/particulate-summary-p2.svg"), "w").write(page_frame(p2))
print("wrote 2 page SVGs")

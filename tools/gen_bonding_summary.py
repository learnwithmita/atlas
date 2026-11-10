#!/usr/bin/env python3
"""Topic 3 - Chemical Bonding and Structure summary sheet, A4-print-safe.

Two A4 pages (1000 x 1414). All diagrams drawn as clean vector, styled to match
the other summary sheets: white cards on #f7f7fb, single indigo accent (#5b5bd6),
indigo-tint info boxes, yellow only for an exam-catch.

Page 1: the three types of bonding - ionic (dot-and-cross for NaCl, MgCl2),
covalent (dot-and-cross for H2, H2O, CH4, CO2), metallic (sea of electrons),
each with its key properties. Page 2: structure and properties - elements /
compounds / mixtures, alloys, a structure-vs-properties table, diamond vs
graphite, and a "deduce the structure" guide.
"""
import math
import os

ROOT = "/Users/ramita/Desktop/atlas"
IND = "#5b5bd6"
INK = "#1d2430"
GREY = "#5e6673"
TINT = "#eeeefb"
YEL = "#fff3bf"
YINK = "#6b5300"
DOTC = "#3f3fae"     # dot colour (one atom)
CRSC = "#c0453f"     # cross colour (other atom)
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


def infobox(x, y, w, s, h=28, bg=TINT, fill="#3b3b86", size=13):
    out = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{bg}"/>'
    out += f'<text x="{x+14}" y="{y+h/2+4.5}" font-size="{size}" font-weight="700" fill="{fill}">{s}</text>'
    return out


def trow(x, y, cells, widths, bold=False, head=False):
    s = ''
    cx = x
    fw = "800" if (bold or head) else "500"
    col = GREY if head else INK
    for c, w in zip(cells, widths):
        s += f'<text x="{cx}" y="{y}" font-size="12.5" font-weight="{fw}" fill="{col}">{c}</text>'
        cx += w
    return s


# ---------- dot-and-cross primitives ----------

def dot(x, y, col=DOTC, r=3.4):
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{col}"/>'


def cross(x, y, col=CRSC, s=3.6):
    return (f'<line x1="{x-s:.1f}" y1="{y-s:.1f}" x2="{x+s:.1f}" y2="{y+s:.1f}" stroke="{col}" stroke-width="2.1"/>'
            f'<line x1="{x-s:.1f}" y1="{y+s:.1f}" x2="{x+s:.1f}" y2="{y-s:.1f}" stroke="{col}" stroke-width="2.1"/>')


def mark(x, y, kind):
    return dot(x, y) if kind == "d" else cross(x, y)


def ring(cx, cy, r, label="", lcol=INK):
    s = f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#ffffff" stroke="{GREY}" stroke-width="1.6"/>'
    if label:
        s += txt(cx, cy + 6, label, 17, "800", lcol, "middle")
    return s


def electrons_on(cx, cy, r, angles, kind):
    """Place marks of one kind at given angles (degrees) on a ring of radius r."""
    s = ''
    for a in angles:
        ex = cx + r * math.cos(math.radians(a))
        ey = cy - r * math.sin(math.radians(a))
        s += mark(ex, ey, kind)
    return s


def epair(mx, my, ax, ay, bx, by, off=4.8):
    """A bonding pair (dot + cross) centred at (mx,my), set across the a->b bond."""
    ang = math.atan2(by - ay, bx - ax)
    px, py = -math.sin(ang), math.cos(ang)   # perpendicular to the bond
    return dot(mx + px * off, my + py * off) + cross(mx - px * off, my - py * off)


def bondpair(ax, ay, bx, by, t=0.5):
    """Bonding pair at fraction t along the bond from atom a to atom b."""
    mx, my = ax + (bx - ax) * t, ay + (by - ay) * t
    return epair(mx, my, ax, ay, bx, by)


# ---------- ionic ----------

def ion_bracket(cx, cy, r, label, charge, inner=""):
    """A bracketed ion: [symbol] with charge, optional inner electron marks."""
    bl, br = cx - r - 14, cx + r + 14
    top, bot = cy - r - 10, cy + r + 10
    s = ring(cx, cy, r, label)
    # square brackets
    for bx, d in ((bl, 10), (br, -10)):
        s += (f'<path d="M {bx+d} {top} L {bx} {top} L {bx} {bot} L {bx+d} {bot}" '
              f'fill="none" stroke="{INK}" stroke-width="2.2"/>')
    s += txt(br + 20, top + 16, charge, 19, "800", IND, "start")
    s += inner
    return s


# ---------- metallic ----------

def metal_ion(cx, cy, r=15):
    s = f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{TINT}" stroke="{IND}" stroke-width="2"/>'
    s += txt(cx, cy + 5, "+", 15, "800", IND, "middle")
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
<rect width="{PAGE_W}" height="{PAGE_H}" fill="#f7f7fb"/>
{body}
</svg>'''


# ============================ PAGE 1 : BONDING ============================

# --- Ionic NaCl: Na+ (empty outer, 2,8) and Cl- (8 outer electrons) ---
def nacl():
    s = ''
    # Na+ ion
    cx, cy = 150, 150
    s += ion_bracket(cx, cy, 30, "Na", "+")
    s += txt(cx, cy + 64, "2,8", 13, "700", GREY, "middle")
    # arrow of transfer
    s += f'<path d="M 232 150 L 300 150" stroke="{IND}" stroke-width="2.4" marker-end="url(#ar)"/>'
    s += txt(266, 138, "1 e", 12, "700", IND, "middle")
    # Cl- ion with 8 outer electrons (7 crosses + 1 transferred dot)
    dx, dy = 390, 150
    inner = electrons_on(dx, dy, 30, [90, 135, 180, 225, 270, 315, 0], "x")
    inner += electrons_on(dx, dy, 30, [45], "d")   # the electron from sodium
    s += ion_bracket(dx, dy, 30, "Cl", "-", inner)
    s += txt(dx, dy + 64, "2,8,8", 13, "700", GREY, "middle")
    return s


# --- Ionic MgCl2: Mg2+ and two Cl- ---
def mgcl2():
    s = ''
    cx, cy = 150, 150
    s += ion_bracket(cx, cy, 30, "Mg", "2+")
    s += txt(cx, cy + 64, "2,8", 13, "700", GREY, "middle")
    for i, (dx, dy) in enumerate([(360, 70), (360, 230)]):
        inner = electrons_on(dx, dy, 30, [90, 135, 180, 225, 270, 315, 0], "x")
        inner += electrons_on(dx, dy, 30, [45], "d")
        s += ion_bracket(dx, dy, 30, "Cl", "-", inner)
    s += f'<path d="M 232 140 L 300 95" stroke="{IND}" stroke-width="2.2" marker-end="url(#ar)"/>'
    s += f'<path d="M 232 160 L 300 205" stroke="{IND}" stroke-width="2.2" marker-end="url(#ar)"/>'
    return s


# --- Covalent H2 ---
def h2(ox, oy):
    s = ring(ox, oy, 26, "H")
    s += ring(ox + 44, oy, 26, "H")
    s += bondpair(ox, oy, ox + 44, oy)           # pair in the overlap
    s += txt(ox + 22, oy + 50, "H2", 13, "800", INK, "middle")
    return s


# --- Covalent H2O ---
def h2o(ox, oy):
    s = ring(ox, oy, 30, "O")
    hl = (ox - 46, oy - 22); hr = (ox + 46, oy - 22)
    s += ring(*hl, 22, "H")
    s += ring(*hr, 22, "H")
    # bonding pairs sit between O and each H (closer to O so they land in the overlap)
    s += bondpair(ox, oy, hl[0], hl[1], t=0.46)
    s += bondpair(ox, oy, hr[0], hr[1], t=0.46)
    # two lone pairs on O (bottom)
    s += dot(ox - 9, oy + 25) + dot(ox + 9, oy + 25)
    s += dot(ox - 9, oy + 12) + dot(ox + 9, oy + 12)
    s += txt(ox, oy + 60, "H2O", 13, "800", INK, "middle")
    return s


# --- Covalent CH4 ---
def ch4(ox, oy):
    s = ring(ox, oy, 30, "C")
    pos = [(ox, oy - 50), (ox, oy + 50), (ox - 50, oy), (ox + 50, oy)]
    for (hx, hy) in pos:
        s += ring(hx, hy, 20, "H")
        s += bondpair(ox, oy, hx, hy, t=0.5)
    s += txt(ox, oy + 76, "CH4", 13, "800", INK, "middle")
    return s


# --- Covalent CO2 (double bonds) ---
def co2(ox, oy):
    s = ring(ox, oy, 30, "C")
    for sgn in (-1, 1):
        oxx = ox + sgn * 72
        s += ring(oxx, oy, 28, "O")
        gx = (ox + oxx) / 2          # gap centre between C and this O
        # double bond = two shared pairs (dot from C, cross from O), stacked
        for dyp in (-8, 8):
            s += dot(gx - 5, oy + dyp) + cross(gx + 5, oy + dyp)
        # two lone pairs on each O (outer side)
        lx = oxx + sgn * 22
        s += dot(lx, oy - 8) + dot(lx, oy - 20)
        s += dot(lx, oy + 8) + dot(lx, oy + 20)
    s += txt(ox, oy + 60, "CO2", 13, "800", INK, "middle")
    return s


# --- Metallic sea of electrons ---
def metal(ox, oy):
    s = ''
    for i in range(3):
        for j in range(4):
            s += metal_ion(ox + 36 + j * 56, oy + 30 + i * 56)
    # free electrons scattered
    import random
    random.seed(5)
    for _ in range(16):
        ex = ox + 20 + random.random() * 210
        ey = oy + 14 + random.random() * 150
        s += f'<circle cx="{ex:.0f}" cy="{ey:.0f}" r="4.2" fill="{CRSC}"/>'
    s += txt(ox + 125, oy + 196, "positive ions in a sea of delocalised electrons", 11.5, "700", GREY, "middle")
    return s


p1 = f'''
<defs><marker id="ar" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 Z" fill="{IND}"/></marker></defs>
<text x="40" y="66" font-size="34" font-weight="800" fill="{INK}">Chemical Bonding and Structure</text>
<rect x="40" y="82" width="246" height="30" rx="15" fill="{TINT}"/>
<text x="56" y="103" font-size="13.5" font-weight="700" fill="{IND}" letter-spacing="1.4">CHEMISTRY · AT A GLANCE</text>
<text x="960" y="70" text-anchor="end" font-size="15" font-weight="600" fill="{GREY}">G3 Chemistry · summary · 1 of 2</text>

{card(40,140,920,360,"Ionic bonding","METAL + NON-METAL · ELECTRON TRANSFER")}
<g transform="translate(70,186) scale(0.84)">{nacl()}</g>
<g transform="translate(560,186) scale(0.84)">{mgcl2()}</g>
{txt(84,410,"Ionic bond = strong electrostatic attraction between oppositely charged ions.",13.5,"700",INK)}
{txt(84,432,"Giant ionic lattice: regular, alternating + and - ions held in all directions.",13,"500",GREY)}
{infobox(70,454,860,"Properties: high melting point; conducts only when molten or dissolved (ions free to move); hard but brittle.",32,TINT,"#3b3b86",12.5)}

{card(40,500,920,470,"Covalent bonding","NON-METALS · SHARED PAIRS OF ELECTRONS")}
<g transform="translate(120,622)">{h2(0,0)}</g>
<g transform="translate(300,622)">{h2o(0,0)}</g>
<g transform="translate(560,622)">{ch4(0,0)}</g>
<g transform="translate(800,622)">{co2(0,0)}</g>
{txt(84,724,"Covalent bond = a shared pair of electrons. Single = 1 pair, double = 2 pairs, triple = 3 pairs.",13.5,"700",INK)}
<g transform="translate(84,752)">
 <circle cx="10" cy="-4" r="3.4" fill="{DOTC}"/>{txt(24,0,"one atom's electrons",12,"500",GREY)}
 <g transform="translate(220,0)">{cross(10,-4)}{txt(24,0,"other atom's electrons",12,"500",GREY)}</g>
</g>
{infobox(70,784,860,"Simple molecular: strong bonds inside molecules, weak forces between them.",30,TINT,"#3b3b86",12.5)}
{infobox(70,822,860,"Properties: low melting point (weak forces between molecules); do not conduct (no free electrons or ions).",32,TINT,"#3b3b86",12.5)}
{infobox(70,864,860,"Exam catch: melting a molecular solid breaks the WEAK forces between molecules, not the covalent bonds.",34,YEL,YINK,12.5)}
{txt(84,932,"Deduce other molecules: bonds = electrons needed for a full shell (H 1, O 2, N 3, C 4, Cl 1).",13,"500",GREY)}

{card(40,990,920,380,"Metallic bonding","GIANT LATTICE OF POSITIVE IONS + FREE ELECTRONS")}
<g transform="translate(70,1050)">{metal(0,0)}</g>
{txt(430,1080,"Metallic bond",15,"800",INK)}
{txt(430,1102,"attraction between positive metal ions and",12.5,"500",GREY)}
{txt(430,1120,"the sea of delocalised (free-moving) electrons.",12.5,"500",GREY)}
{txt(430,1168,"Why metals...",15,"800",INK)}
{txt(430,1190,"conduct: delocalised electrons free to move, carry charge.",12.5,"500",GREY)}
{txt(430,1210,"are malleable: layers of ions slide, electron sea holds them.",12.5,"500",GREY)}
{txt(430,1230,"high melting point: strong attraction needs much energy.",12.5,"500",GREY)}
{infobox(70,1300,860,"Conduction rule: ionic = free IONS (molten/aqueous); metal and graphite = free ELECTRONS; molecular = never.",36,YEL,YINK,12.5)}
'''


# ============================ PAGE 2 : STRUCTURE & PROPERTIES ============================

def alloy_diagram(ox, oy):
    s = ''
    # pure metal: neat rows of same-size circles
    for i in range(3):
        for j in range(4):
            s += f'<circle cx="{ox+22+j*34}" cy="{oy+22+i*34}" r="15" fill="{TINT}" stroke="{IND}" stroke-width="1.6"/>'
    s += txt(ox + 80, oy + 134, "pure metal", 12.5, "800", INK, "middle")
    s += txt(ox + 80, oy + 152, "layers slide: soft", 11.5, "500", GREY, "middle")
    # alloy: same rows with some larger different atoms distorting
    bx = ox + 230
    big = {(0, 1), (1, 3), (2, 0)}
    for i in range(3):
        for j in range(4):
            if (i, j) in big:
                s += f'<circle cx="{bx+22+j*34}" cy="{oy+22+i*34}" r="20" fill="#f6dede" stroke="{CRSC}" stroke-width="1.8"/>'
            else:
                s += f'<circle cx="{bx+22+j*34}" cy="{oy+22+i*34}" r="15" fill="{TINT}" stroke="{IND}" stroke-width="1.6"/>'
    s += txt(bx + 80, oy + 134, "alloy", 12.5, "800", INK, "middle")
    s += txt(bx + 80, oy + 152, "distorted layers: harder", 11.5, "500", GREY, "middle")
    return s


def diamond_graphite(ox, oy):
    s = ''
    # diamond: tetrahedral node, 4 bonds
    cx, cy = ox + 70, oy + 70
    for a in (90, 210, 330, 270):
        ex = cx + 46 * math.cos(math.radians(a))
        ey = cy - 46 * math.sin(math.radians(a))
        s += f'<line x1="{cx}" y1="{cy}" x2="{ex:.0f}" y2="{ey:.0f}" stroke="{IND}" stroke-width="2.4"/>'
        s += f'<circle cx="{ex:.0f}" cy="{ey:.0f}" r="11" fill="{TINT}" stroke="{IND}" stroke-width="1.8"/>'
    s += f'<circle cx="{cx}" cy="{cy}" r="12" fill="{IND}"/>'
    s += txt(cx, oy + 158, "Diamond", 13, "800", INK, "middle")
    s += txt(cx, oy + 176, "4 bonds each, rigid 3D", 11, "500", GREY, "middle")
    s += txt(cx, oy + 192, "very hard · no free e · cutting tools", 11, "500", GREY, "middle")
    # graphite: three stacked hex layers
    gx = ox + 360
    for k, ly in enumerate((oy + 24, oy + 64, oy + 104)):
        pts = []
        for a in range(0, 360, 60):
            pts.append((gx + 46 * math.cos(math.radians(a)), ly + 16 * math.sin(math.radians(a))))
        d = "M " + " L ".join(f"{p[0]:.0f},{p[1]:.0f}" for p in pts) + " Z"
        s += f'<path d="{d}" fill="none" stroke="{IND}" stroke-width="2"/>'
    s += txt(gx, oy + 158, "Graphite", 13, "800", INK, "middle")
    s += txt(gx, oy + 176, "3 bonds each, layers", 11, "500", GREY, "middle")
    s += txt(gx, oy + 192, "soft lubricant · delocalised e conduct", 11, "500", GREY, "middle")
    return s


p2 = f'''
<text x="40" y="52" font-size="20" font-weight="800" fill="{INK}">Chemical Bonding and Structure</text>
<text x="960" y="52" text-anchor="end" font-size="15" font-weight="600" fill="{GREY}">G3 Chemistry · summary · 2 of 2</text>

{card(40,70,920,190,"Elements, compounds and mixtures","")}
{txt(84,138,"Element",14,"800",INK)}{txt(84,160,"one type of atom only",12.5,"500",GREY)}
{txt(370,138,"Compound",14,"800",INK)}{txt(370,160,"different elements chemically",12.5,"500",GREY)}{txt(370,178,"combined, fixed ratio; new properties",12.5,"500",GREY)}
{txt(690,138,"Mixture",14,"800",INK)}{txt(690,160,"not combined, any ratio;",12.5,"500",GREY)}{txt(690,178,"keeps components' properties",12.5,"500",GREY)}
{infobox(70,206,860,"A compound forms in a chemical reaction and has different properties from its elements; a mixture separates by physical methods.",34,TINT,"#3b3b86",12)}

{card(40,280,920,260,"Alloys","MIXTURE OF A METAL WITH OTHER ELEMENTS")}
<g transform="translate(70,362)">{alloy_diagram(0,0)}</g>
{txt(620,360,"Why harder?",14,"800",INK)}
{txt(620,382,"different-sized atoms distort the",12.5,"500",GREY)}
{txt(620,400,"regular layers, so they can no longer",12.5,"500",GREY)}
{txt(620,418,"slide over each other easily.",12.5,"500",GREY)}
{txt(620,452,"Brass = copper + zinc",12.5,"700",INK)}
{txt(620,472,"Stainless steel = iron + carbon + chromium",12.5,"700",INK)}

{card(40,550,920,330,"Structure decides properties","MELTING POINT · CONDUCTIVITY")}
{trow(70,628,["Structure","Melting pt","Conducts?","Example"],[250,170,230,200],head=True)}
<line x1="70" y1="638" x2="930" y2="638" stroke="#e4e8f1" stroke-width="1.4"/>
{trow(70,668,["Giant ionic","high","molten / aqueous only","NaCl"],[250,170,230,200],bold=True)}
{trow(70,702,["Simple molecular","low","no","iodine, methane"],[250,170,230,200],bold=True)}
{trow(70,736,["Macromolecule","moderate","no","poly(ethene)"],[250,170,230,200],bold=True)}
{trow(70,770,["Giant covalent","very high","no (graphite: yes)","diamond, SiO2"],[250,170,230,200],bold=True)}
{trow(70,804,["Metallic","high","yes (solid too)","copper, iron"],[250,170,230,200],bold=True)}
{infobox(70,828,860,"Macromolecule = a very large molecule of many repeating units joined by covalent bonds (long chains).",34,TINT,"#3b3b86",12)}

{card(40,900,920,320,"Diamond and graphite","BOTH GIANT COVALENT CARBON")}
<g transform="translate(90,952)">{diamond_graphite(0,0)}</g>
{infobox(70,1168,860,"Same element, different structure: the number of bonds per carbon and the layers explain every property.",34,YEL,YINK,12.5)}

{card(40,1240,920,130,"Deduce the structure from the properties","")}
{txt(84,1300,"high mp + conducts only molten/aqueous + brittle",12.5,"700",INK)}{txt(640,1300,"giant ionic",12.5,"800",IND)}
{txt(84,1322,"low mp + does not conduct",12.5,"700",INK)}{txt(640,1322,"simple molecular",12.5,"800",IND)}
{txt(84,1344,"very high mp + hard + no conduction (graphite: soft, conducts)",12.5,"700",INK)}{txt(640,1344,"giant covalent",12.5,"800",IND)}
{txt(84,1366,"conducts as a solid + malleable + high mp",12.5,"700",INK)}{txt(640,1366,"metallic",12.5,"800",IND)}
'''

os.makedirs(os.path.join(ROOT, "docs/guides"), exist_ok=True)
open(os.path.join(ROOT, "docs/guides/bonding-summary-p1.svg"), "w").write(page_frame(p1))
open(os.path.join(ROOT, "docs/guides/bonding-summary-p2.svg"), "w").write(page_frame(p2))
print("wrote 2 page SVGs")

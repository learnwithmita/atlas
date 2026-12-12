#!/usr/bin/env python3
"""Standalone vector diagrams for Topic 3 (electron-exact, so correct counts):
  - ion-formation : Na + Cl electron transfer -> Na+ and Cl- (full shells)
  - dot-cross-ionic : NaCl and MgCl2 dot-and-cross
  - dot-cross-covalent : H2, H2O, CH4, CO2 dot-and-cross
These are built as vector (not AI art) because image models misrender electron
counts, and the counts are exactly what G3 examines. House style: indigo accent
#5b5bd6, dots = one atom's electrons, crosses = the other's, no em dashes.
Emits one SVG per diagram to docs/guides/_vec_*.svg.
"""
import math, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "guides")

IND = "#5b5bd6"
INK = "#1d2430"
GREY = "#5e6673"
TINT = "#eeeefb"
DOTC = "#3f3fae"     # dot colour (one atom)
CRSC = "#c0453f"     # cross colour (other atom)
MINUS = chr(8722)
FONT = "Helvetica, Arial, sans-serif"


def txt(x, y, s, size=14, w="500", fill=INK, anchor="start"):
    return (f'<text x="{x}" y="{y}" font-family="{FONT}" font-size="{size}" '
            f'font-weight="{w}" fill="{fill}" text-anchor="{anchor}">{s}</text>')


def dot(x, y, col=DOTC, r=3.4):
    return f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{r}" fill="{col}"/>'


def cross(x, y, col=CRSC, s=3.6):
    return (f'<line x1="{x-s:.1f}" y1="{y-s:.1f}" x2="{x+s:.1f}" y2="{y+s:.1f}" stroke="{col}" stroke-width="2.1"/>'
            f'<line x1="{x-s:.1f}" y1="{y+s:.1f}" x2="{x+s:.1f}" y2="{y-s:.1f}" stroke="{col}" stroke-width="2.1"/>')


def mark(x, y, kind):
    return dot(x, y) if kind == "d" else cross(x, y)


def ring(cx, cy, r, label="", lcol=INK, fs=17):
    s = f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#ffffff" stroke="{GREY}" stroke-width="1.6"/>'
    if label:
        s += txt(cx, cy + fs * 0.35, label, fs, "800", lcol, "middle")
    return s


def ring_o(cx, cy, r, label="", fs=17):
    """No-fill ring, so atoms drawn close together OVERLAP visibly (Venn style),
    with the shared pair sitting in the overlap lens."""
    s = f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{GREY}" stroke-width="1.8"/>'
    if label:
        s += txt(cx, cy + fs * 0.35, label, fs, "800", INK, "middle")
    return s


def mark_at(cx, cy, r, a, kind):
    return mark(cx + r * math.cos(math.radians(a)), cy - r * math.sin(math.radians(a)), kind)


def epair_ring(cx, cy, r, ang, k1, k2, spread=6.5):
    a = math.radians(ang)
    bx, by = cx + r * math.cos(a), cy - r * math.sin(a)
    tx, ty = -math.sin(a), -math.cos(a)
    return mark(bx + tx * spread, by + ty * spread, k1) + mark(bx - tx * spread, by - ty * spread, k2)


def epair(mx, my, ax, ay, bx, by, off=4.8):
    ang = math.atan2(by - ay, bx - ax)
    px, py = -math.sin(ang), math.cos(ang)
    return dot(mx + px * off, my + py * off) + cross(mx - px * off, my - py * off)


def bondpair(ax, ay, bx, by, t=0.5):
    mx, my = ax + (bx - ax) * t, ay + (by - ay) * t
    return epair(mx, my, ax, ay, bx, by)


# ---------- electron-shell atoms (for ion formation) ----------

CAPS = [90, -90, 0, 180]   # N, S, E, W (fill order)


def place_shell(cx, cy, r, count, kind):
    s, base, rem = "", count // 4, count % 4
    for i, a in enumerate(CAPS):
        here = base + (1 if i < rem else 0)
        if here == 1:
            s += mark_at(cx, cy, r, a, kind)
        elif here >= 2:
            s += epair_ring(cx, cy, r, a, kind, kind)
    return s


def cl_outer_transfer(cx, cy, r):
    """Cl- outer shell: 8 electrons as 4 pairs; the W pair is cross + the dot
    gained from sodium, so the transferred electron is visible."""
    s = epair_ring(cx, cy, r, 90, "x", "x")
    s += epair_ring(cx, cy, r, -90, "x", "x")
    s += epair_ring(cx, cy, r, 0, "x", "x")
    s += epair_ring(cx, cy, r, 180, "x", "d")
    return s


def atom(cx, cy, symbol, shells, kind, outer=None, nr=20, step=26):
    s = f'<circle cx="{cx}" cy="{cy}" r="{nr}" fill="{TINT}" stroke="{INK}" stroke-width="1.6"/>'
    s += txt(cx, cy + 6, symbol, 18, "800", INK, "middle")
    for i, count in enumerate(shells):
        r = nr + 18 + i * step
        s += f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{GREY}" stroke-width="1.3"/>'
        if outer and i == len(shells) - 1:
            s += outer(cx, cy, r)
        else:
            s += place_shell(cx, cy, r, count, kind)
    return s


def bracket(cx, cy, r, charge):
    bl, br = cx - r - 16, cx + r + 16
    top, bot = cy - r - 12, cy + r + 12
    s = ""
    for bx, d in ((bl, 12), (br, -12)):
        s += (f'<path d="M {bx+d} {top} L {bx} {top} L {bx} {bot} L {bx+d} {bot}" '
              f'fill="none" stroke="{INK}" stroke-width="2.2"/>')
    s += f'<text x="{br+18}" y="{top+26}" font-family="{FONT}" font-size="26" font-weight="800" fill="{IND}">{charge}</text>'
    return s


def svg(vb_w, vb_h, body):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {vb_w} {vb_h}" '
            f'font-family="{FONT}">'
            f'<defs><marker id="ar" markerWidth="9" markerHeight="9" refX="7" refY="4.5" '
            f'orient="auto"><path d="M0,0 L9,4.5 L0,9 Z" fill="{IND}"/></marker></defs>'
            f'<rect width="{vb_w}" height="{vb_h}" fill="#ffffff"/>{body}</svg>')


def key(x, y, w="700"):
    s = dot(x + 6, y - 4)
    s += txt(x + 18, y, "= electron from one atom", 17, w, GREY)
    s += cross(x + 268, y - 4)
    s += txt(x + 282, y, "= electron from the other atom", 17, w, GREY)
    return s


def title(cx, y, s):
    return txt(cx, y, s, 30, "800", INK, "middle")


# ---------------- 1. Ion formation ----------------

def build_ion_formation():
    W, H = 1240, 560
    cyc = 300
    b = title(W / 2, 60, "Forming ions by transferring electrons")
    # atoms (before)
    b += atom(185, cyc, "Na", [2, 8, 1], "d")
    b += atom(500, cyc, "Cl", [2, 8, 7], "x")
    b += txt(185, cyc + 150, "sodium atom", 18, "800", INK, "middle")
    b += txt(185, cyc + 176, "Na  (2,8,1)", 16, "600", GREY, "middle")
    b += txt(500, cyc + 150, "chlorine atom", 18, "800", INK, "middle")
    b += txt(500, cyc + 176, "Cl  (2,8,7)", 16, "600", GREY, "middle")
    # transfer arrow: its BASE sits just above Na's single VALENCE electron
    # (185, cyc-90), so it clearly comes from that electron, and its head lands
    # ON Cl's outer (valence) shell.
    # end exactly ON Cl's outer shell (radius 90 from Cl centre at (500, cyc)) so
    # the arrowhead tip touches the shell
    b += (f'<path d="M 185 {cyc-102} C 290 {cyc-150}, 410 {cyc-140}, 448 {cyc-73}" '
          f'fill="none" stroke="{IND}" stroke-width="2.6" marker-end="url(#ar)"/>')
    b += txt(330, cyc - 156, "1 electron transferred", 17, "700", IND, "middle")
    # gives
    b += txt(690, cyc + 6, "gives", 18, "800", GREY, "middle")
    b += (f'<path d="M 650 {cyc+26} L 730 {cyc+26}" stroke="{GREY}" stroke-width="2.4" '
          f'marker-end="url(#ar)"/>')
    # ions (after)
    b += atom(870, cyc, "Na", [2, 8], "d")
    b += bracket(870, cyc, 72, "+")
    b += atom(1120, cyc, "Cl", [2, 8, 8], "x", outer=cl_outer_transfer)
    b += bracket(1120, cyc, 98, MINUS)
    b += txt(870, cyc + 150, "sodium ion", 18, "800", INK, "middle")
    b += txt(870, cyc + 176, "Na" + chr(8314) + "  (2,8)", 16, "600", GREY, "middle")
    b += txt(1120, cyc + 150, "chloride ion", 18, "800", INK, "middle")
    b += txt(1120, cyc + 176, "Cl" + chr(8315) + "  (2,8,8)", 16, "600", GREY, "middle")
    b += key(330, H - 34)
    open(os.path.join(OUT, "_vec_ion-formation.svg"), "w").write(svg(W, H, b))
    print("wrote _vec_ion-formation.svg")


# ---------------- 2. Dot-and-cross: ionic ----------------

def nacl(ox, oy):
    s = ring(ox, oy, 30, "Na")
    s += bracket(ox, oy, 30, "+")
    s += txt(ox, oy + 58, "2,8", 15, "700", GREY, "middle")
    s += f'<path d="M {ox+98} {oy} L {ox+162} {oy}" stroke="{IND}" stroke-width="2.4" marker-end="url(#ar)"/>'
    s += txt(ox + 130, oy - 14, "1 e" + MINUS, 14, "700", IND, "middle")
    dx = ox + 256
    s += ring(dx, oy, 30, "Cl")
    s += epair_ring(dx, oy, 30, 90, "x", "x")
    s += epair_ring(dx, oy, 30, -90, "x", "x")
    s += epair_ring(dx, oy, 30, 0, "x", "x")
    s += epair_ring(dx, oy, 30, 180, "x", "d")
    s += bracket(dx, oy, 30, MINUS)
    s += txt(dx, oy + 58, "2,8,8", 15, "700", GREY, "middle")
    return s


def mgcl2(ox, oy):
    s = ring(ox, oy, 30, "Mg")
    s += bracket(ox, oy, 30, "2+")
    s += txt(ox, oy + 58, "2,8", 15, "700", GREY, "middle")
    # Cl- ions set beside Mg (not too far apart); the Cl bracket's left edge is at
    # dx-46, so arrows must stop short of that so they don't poke into the bracket.
    for (dx, dy) in [(ox + 296, oy - 104), (ox + 296, oy + 104)]:
        s += ring(dx, dy, 30, "Cl")
        s += epair_ring(dx, dy, 30, 90, "x", "x")
        s += epair_ring(dx, dy, 30, -90, "x", "x")
        s += epair_ring(dx, dy, 30, 0, "x", "x")
        s += epair_ring(dx, dy, 30, 180, "x", "d")
        s += bracket(dx, dy, 30, MINUS)
    # two separate arrows, started right of the 2+ and ending clear of the bracket
    s += f'<path d="M {ox+150} {oy-56} L {ox+226} {oy-92}" stroke="{IND}" stroke-width="2.2" marker-end="url(#ar)"/>'
    s += f'<path d="M {ox+150} {oy+56} L {ox+226} {oy+92}" stroke="{IND}" stroke-width="2.2" marker-end="url(#ar)"/>'
    return s


def build_ionic():
    W, H = 1120, 960
    b = title(W / 2, 58, "Ionic bonding: dot-and-cross")
    b += txt(W / 2, 92, "a metal gives its outer electrons to a non-metal, forming ions", 17, "600", GREY, "middle")
    # NaCl
    b += txt(320, 165, "sodium chloride  (NaCl)", 19, "800", INK, "middle")
    b += nacl(195, 270)
    # MgCl2 (two Cl- stacked; give it vertical room so nothing overlaps)
    b += txt(150, 485, "magnesium chloride  (MgCl" + chr(8322) + ")", 19, "800", INK, "start")
    b += mgcl2(195, 700)
    b += key(330, H - 44)
    open(os.path.join(OUT, "_vec_dot-cross-ionic.svg"), "w").write(svg(W, H, b))
    print("wrote _vec_dot-cross-ionic.svg")


# ---------------- 3. Dot-and-cross: covalent ----------------

def _lens_pt(ax, ay, bx, by, ra, rb, frac=0.5):
    """Point in the overlap lens between circles a(ra) and b(rb): along the
    centre line, the overlap runs from (d-rb) to ra measured from a; take its
    midpoint so the shared pair sits squarely between the two arcs."""
    d = math.hypot(bx - ax, by - ay) or 1
    t = (d - rb) + ((ra - (d - rb)) * frac)
    return ax + (bx - ax) / d * t, ay + (by - ay) / d * t


def _share(ax, ay, bx, by, ra, rb):
    mx, my = _lens_pt(ax, ay, bx, by, ra, rb)
    return epair(mx, my, ax, ay, bx, by)


def h2(ox, oy):
    # two circles overlapping; shared pair in the overlap
    s = ring_o(ox, oy, 30, "H") + ring_o(ox + 40, oy, 30, "H")
    s += _share(ox, oy, ox + 40, oy, 30, 30)
    return s


def h2o(ox, oy):
    rO, rH = 38, 25
    s = ring_o(ox, oy, rO, "O")
    hl, hr = (ox - 40, oy - 26), (ox + 40, oy - 26)
    s += ring_o(*hl, rH, "H") + ring_o(*hr, rH, "H")
    for (hx, hy) in (hl, hr):          # shared pair in each overlap lens
        s += _share(ox, oy, hx, hy, rO, rH)
    # two lone pairs ON the O shell edge (radius rO), spread across the lower side
    s += epair_ring(ox, oy, rO, 216, "d", "d")
    s += epair_ring(ox, oy, rO, 324, "d", "d")
    return s


def ch4(ox, oy):
    rC, rH = 34, 24
    s = ring_o(ox, oy, rC, "C")
    for (hx, hy) in [(ox, oy - 46), (ox, oy + 46), (ox - 46, oy), (ox + 46, oy)]:
        s += ring_o(hx, hy, rH, "H")   # each H overlaps C
        s += _share(ox, oy, hx, hy, rC, rH)   # shared pair in each overlap lens
    return s


def co2(ox, oy):
    rC, rO = 32, 32
    s = ring_o(ox, oy, rC, "C")
    for sgn in (-1, 1):
        oxx = ox + sgn * 50            # O overlaps C (closer, so the lens is clear)
        s += ring_o(oxx, oy, rO, "O")
        mx = (ox + oxx) / 2            # lens centre (double bond = two shared pairs)
        # both shared pairs sit INSIDE the overlap lens: tight horizontal spread
        # (dot from C on the C side, cross from O on the O side) and small stack
        for dyp in (-7, 7):
            s += dot(mx - sgn * 4, oy + dyp) + cross(mx + sgn * 4, oy + dyp)
        # two lone pairs on each O: O's OWN electrons, so crosses (not dots),
        # on the outer edge of the shell, spread apart
        if sgn < 0:
            s += epair_ring(oxx, oy, rO, 150, "x", "x") + epair_ring(oxx, oy, rO, 210, "x", "x")
        else:
            s += epair_ring(oxx, oy, rO, 30, "x", "x") + epair_ring(oxx, oy, rO, 330, "x", "x")
    return s


def build_covalent():
    W, H = 1080, 760
    b = title(W / 2, 58, "Covalent bonding: dot-and-cross")
    b += txt(W / 2, 92, "non-metal atoms share pairs of electrons", 17, "600", GREY, "middle")
    cells = [
        (270, 250, "hydrogen  (H" + chr(8322) + ")", lambda: h2(240, 250)),
        (810, 250, "water  (H" + chr(8322) + "O)", lambda: h2o(810, 258)),
        (270, 540, "methane  (CH" + chr(8324) + ")", lambda: ch4(270, 540)),
        (810, 540, "carbon dioxide  (CO" + chr(8322) + ")", lambda: co2(810, 540)),
    ]
    for (lx, ly, name, fn) in cells:
        b += txt(lx, ly - 110, name, 19, "800", INK, "middle")
        b += fn()
    b += key(300, H - 40)
    open(os.path.join(OUT, "_vec_dot-cross-covalent.svg"), "w").write(svg(W, H, b))
    print("wrote _vec_dot-cross-covalent.svg")


build_ion_formation()
build_ionic()
build_covalent()

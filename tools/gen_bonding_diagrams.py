#!/usr/bin/env python3
"""Overlay exam labels on Mita's generated structure images (Topic 3).

For each raw image: tight-crop to content, embed it in an SVG, and add
leader-line + white-halo labels and a caption, in the house style
(indigo #5b5bd6 accent, neutral ink, no em dashes). Emits one SVG per
diagram to docs/guides/ for rendering with qlmanage + sips.
"""
import base64, io, math, os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIAG = os.path.join(ROOT, "assets", "diagrams")
OUT = os.path.join(ROOT, "docs", "guides")

IND = "#5b5bd6"      # indigo accent
INK = "#1d2430"      # near-black text
GREY = "#5e6673"     # secondary text
LEAD = "#2b3240"     # dark leader line (over a white casing, as on the apparatus sheets)
HALO = "#ffffff"
PAD = 28             # px padding around detected content

# Canvas margins around the (scaled) image
MW = 1480            # image display width
ML, MRr = 360, 440   # left / right margin for labels
MT, MB = 120, 250    # top margin / bottom caption band


def crop(name):
    im = Image.open(os.path.join(DIAG, f"{name}-raw.jpg")).convert("RGB")
    g = im.convert("L").point(lambda p: 0 if p < 238 else 255)
    inv = g.point(lambda p: 255 - p)
    x0, y0, x1, y1 = inv.getbbox()
    x0 = max(0, x0 - PAD); y0 = max(0, y0 - PAD)
    x1 = min(im.width, x1 + PAD); y1 = min(im.height, y1 + PAD)
    c = im.crop((x0, y0, x1, y1))
    buf = io.BytesIO(); c.save(buf, "PNG")
    uri = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
    return uri, c.width, c.height


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _leader(sx, sy, ex, ey):
    """White-cased dark leader line."""
    return (f'<line x1="{sx}" y1="{sy}" x2="{ex:.1f}" y2="{ey:.1f}" stroke="{HALO}" '
            f'stroke-width="8" stroke-linecap="round"/>'
            f'<line x1="{sx}" y1="{sy}" x2="{ex:.1f}" y2="{ey:.1f}" stroke="{LEAD}" '
            f'stroke-width="3" stroke-linecap="round"/>')


def _text(tx, ty, lines, anchor):
    out, dy = [], 0
    for i, ln in enumerate(lines):
        fs = 34 if i == 0 else 30
        out.append(
            f'<text x="{tx}" y="{ty+dy}" font-family="Helvetica,Arial,sans-serif" '
            f'font-size="{fs}" font-weight="800" fill="{INK}" '
            f'text-anchor="{anchor}" stroke="{HALO}" stroke-width="6" '
            f'paint-order="stroke" >{esc(ln)}</text>')
        dy += fs + 8
    return "\n".join(out)


def label(tx, ty, lines, px, py, anchor="start", kind="dot"):
    """White-halo text at (tx,ty) with a SHORT leader to (px,py). kinds:
      dot      - filled indigo dot ringed in white, ON the target (apparatus style)
      ring     - hollow ring AROUND the target (e.g. an electron), leader to its
                 edge so the target stays visible inside
      gaparrow - a vertical double-headed arrow spanning (px, py+-S), to mark the
                 space BETWEEN two layers; leader meets the arrow.
    Each label reads as one bold unit."""
    sx = tx + 12 if anchor == "end" else tx - 12   # leader starts at text edge
    sy = ty - 8
    out = []
    if kind == "ring":
        R = 22
        dx, dy = px - sx, py - sy
        d = math.hypot(dx, dy) or 1
        ex, ey = px - dx / d * R, py - dy / d * R     # stop leader at ring edge
        out.append(_leader(sx, sy, ex, ey))
        out.append(f'<circle cx="{px}" cy="{py}" r="{R}" fill="none" stroke="{HALO}" stroke-width="7"/>')
        out.append(f'<circle cx="{px}" cy="{py}" r="{R}" fill="none" stroke="{LEAD}" stroke-width="3.5"/>')
    elif kind == "gaparrow":
        S = 66
        ty0, ty1 = py - S, py + S
        ex = px + (16 if anchor == "start" else -16)   # leader meets arrow at its side
        ey = max(ty0 + 10, min(ty1 - 10, sy))
        out.append(_leader(sx, sy, ex, ey))
        # white casing + dark shaft
        out.append(f'<line x1="{px}" y1="{ty0}" x2="{px}" y2="{ty1}" stroke="{HALO}" stroke-width="9" stroke-linecap="round"/>')
        out.append(f'<line x1="{px}" y1="{ty0}" x2="{px}" y2="{ty1}" stroke="{LEAD}" stroke-width="3.5"/>')
        # arrowheads (up at top layer, down at middle layer), white-haloed
        for cy_, s in ((ty0, 1), (ty1, -1)):
            tip = cy_
            out.append(
                f'<path d="M {px} {tip} L {px-11} {tip+s*20} L {px+11} {tip+s*20} Z" '
                f'fill="{LEAD}" stroke="{HALO}" stroke-width="3" stroke-linejoin="round"/>')
    elif kind == "line":   # leader only (e.g. pointing to a box edge)
        out.append(_leader(sx, sy, px, py))
    else:  # dot
        out.append(_leader(sx, sy, px, py))
        out.append(f'<circle cx="{px}" cy="{py}" r="9" fill="{IND}" stroke="{HALO}" stroke-width="4"/>')
    out.append(_text(tx, ty, lines, anchor))
    return "\n".join(out)


def build(name, title, caption, labels, extras=None):
    uri, iw, ih = crop(name)
    scale = MW / iw
    dw, dh = MW, ih * scale
    W = ML + MW + MRr
    H = MT + dh + MB
    ix, iy = ML, MT  # image top-left on canvas

    def P(x, y):  # crop-frame -> canvas coords
        return ix + x * scale, iy + y * scale

    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {int(W)} {int(H)}">',
           f'<rect width="{int(W)}" height="{int(H)}" fill="#ffffff"/>',
           f'<text x="{int(W/2)}" y="70" font-family="Helvetica,Arial,sans-serif" '
           f'font-size="46" font-weight="800" fill="{INK}" text-anchor="middle">{esc(title)}</text>',
           f'<image x="{ix}" y="{iy}" width="{int(dw)}" height="{int(dh)}" href="{uri}"/>']
    if extras:
        svg.append(extras(P))
    for spec in labels:
        tx, ty, lines, cx, cy, anchor = spec[:6]
        kind = spec[6] if len(spec) > 6 else "dot"
        px, py = P(cx, cy)
        svg.append(label(tx, ty, lines, px, py, anchor, kind))
    # caption band
    cy0 = iy + dh + 70
    svg.append(f'<rect x="{ML}" y="{cy0-44}" width="{MW}" height="4" fill="{IND}"/>')
    for i, cl in enumerate(caption):
        svg.append(
            f'<text x="{int(W/2)}" y="{cy0 + i*44}" font-family="Helvetica,Arial,sans-serif" '
            f'font-size="33" font-weight="{"700" if i==0 else "500"}" '
            f'fill="{INK if i==0 else GREY}" text-anchor="middle">{esc(cl)}</text>')
    svg.append("</svg>")
    path = os.path.join(OUT, f"_diag_{name}.svg")
    with open(path, "w") as f:
        f.write("\n".join(svg))
    print("wrote", path, f"(img {iw}x{ih})")


# crop frames (recomputed in build); target points below are in CROP-frame px.
# ionic-lattice crop bbox ~ (115,81). diamond (154,166). metallic (234,160). graphite (117,202).
build(
    "ionic-lattice", "Giant ionic lattice (sodium chloride)",
    ["Oppositely charged ions held in a regular repeating 3D lattice",
     "Strong electrostatic attraction in all directions: high melting point, hard, brittle"],
    [
        (300, 880, ["positive ion", "Na⁺ (smaller)"], 150, 905, "end"),
        (1850, 430, ["negative ion", "Cl⁻ (larger)"], 1620, 430, "start"),
    ],
)
build(
    "diamond", "Diamond (giant covalent)",
    ["Each carbon atom forms 4 strong covalent bonds in a rigid 3D network",
     "Very hard, very high melting point, does not conduct electricity"],
    [
        (1850, 720, ["each carbon atom", "bonded to 4 others"], 1095, 900, "start"),
        (300, 1080, ["strong covalent", "bond"], 335, 1110, "end"),
    ],
)
build(
    "metallic", "Metallic bonding",
    ["A lattice of positive metal ions in a sea of delocalised (free) electrons",
     "Strong attraction = high melting point; free electrons carry charge and heat"],
    [
        (300, 740, ["positive", "metal ions"], 150, 720, "end"),
        (1850, 650, ["sea of delocalised", "electrons (free to move)"], 1480, 583, "start", "ring"),
    ],
)
def _graphite_box(P):
    """Box the whole bottom layer to show one flat layer of hexagonal rings."""
    x0, y0 = P(150, 1035)
    x1, y1 = P(1605, 1632)
    w, h, rx = x1 - x0, y1 - y0, 26
    return (f'<rect x="{x0-3:.0f}" y="{y0-3:.0f}" width="{w+6:.0f}" height="{h+6:.0f}" '
            f'rx="{rx+3}" fill="none" stroke="#ffffff" stroke-width="9"/>'
            f'<rect x="{x0:.0f}" y="{y0:.0f}" width="{w:.0f}" height="{h:.0f}" '
            f'rx="{rx}" fill="none" stroke="{IND}" stroke-width="4"/>')


build(
    "graphite", "Graphite (giant covalent)",
    ["Layers of carbon atoms, each bonded to 3 others by strong covalent bonds",
     "Weak forces between layers let them slide (soft); free electrons conduct along layers"],
    [
        (300, 300, ["each carbon atom", "bonded to 3 others"], 318, 240, "end"),
        (1850, 600, ["weak forces", "between layers", "(layers slide)"], 1310, 595, "start", "gaparrow"),
        (300, 1232, ["flat layer of", "hexagonal rings"], 150, 1332, "end", "line"),
    ],
    extras=_graphite_box,
)

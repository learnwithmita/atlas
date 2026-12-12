#!/usr/bin/env python3
"""Topic 1 — Experimental Chemistry summary sheet, A4-print-safe.

Two A4 pages (1000 x 1414, the A4 ratio). All apparatus is drawn as clean
vector line art (no photos), styled to match the Biology summary sheets:
white cards on #f7f7fb, single indigo accent (#5b5bd6), indigo-tint info boxes.

Page 1: measuring apparatus, drying gases, collecting gases, following a rate.
Page 2: separating mixtures (filtration, fractional distillation, separating
funnel), paper chromatography + Rf, and purity from melting/boiling points.

Outputs two page SVGs to docs/guides/. A companion render step
(qlmanage + sips) turns them into 2000x2828 PNG masters and a stacked
2000x5656 in-app image.
"""
import base64
import io
import os
from PIL import Image

ROOT = "/Users/ramita/Desktop/atlas"
DIAG = os.path.join(ROOT, "assets", "diagrams")


def apimg(name, x, y, w, h):
    """Embed a labelled apparatus PNG (Mita's art), auto-cropped to its content
    and fit inside the box (x,y,w,h) keeping its aspect ratio."""
    im = Image.open(os.path.join(DIAG, name)).convert("RGB")
    g = im.convert("L").point(lambda p: 0 if p < 250 else 255)
    bbox = g.point(lambda p: 255 - p).getbbox()
    if bbox:
        im = im.crop(bbox)
    buf = io.BytesIO()
    im.save(buf, "PNG")
    uri = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
    return (f'<image x="{x}" y="{y}" width="{w}" height="{h}" href="{uri}" '
            f'preserveAspectRatio="xMidYMid meet"/>')
IND = "#5b5bd6"      # single accent
INK = "#1d2430"      # body ink / glass outlines
GREY = "#5e6673"
LIQ = "#d7ddf7"      # liquid fill (indigo tint)
WATER = "#cfe0f3"    # water fill (blue tint)
TINT = "#eeeefb"     # info-box background (matches bio sheets)
YEL = "#fff3bf"      # reserved: one "exam catch" highlight per page
YINK = "#6b5300"
PAGE_W, PAGE_H = 1000, 1414


# ----------------------------------------------------------------- primitives
def txt(x, y, s, size=14, w="500", fill=INK, anchor="start", ls=0):
    extra = f' letter-spacing="{ls}"' if ls else ""
    return (f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{w}" '
            f'fill="{fill}" text-anchor="{anchor}"{extra}>{s}</text>')


def label(tx, ty, ax, ay, title, anchor="start"):
    """Leader line + accent dot + haloed label text (like the bio imglabel)."""
    s = f'<line x1="{tx}" y1="{ty-5}" x2="{ax}" y2="{ay}" stroke="{GREY}" stroke-width="1.6"/>'
    s += f'<circle cx="{ax}" cy="{ay}" r="4.5" fill="{IND}"/>'
    s += (f'<text x="{tx}" y="{ty}" text-anchor="{anchor}" font-size="13.5" font-weight="700" '
          f'fill="{INK}" stroke="#ffffff" stroke-width="4" paint-order="stroke" '
          f'stroke-linejoin="round">{title}</text>')
    return s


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
        s += f'<text x="{cx}" y="{y}" font-size="13" font-weight="{fw}" fill="{col}">{c}</text>'
        cx += w
    return s


# ---------------------------------------------------------------- apparatus
def glass(d):
    return f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>'


def conical(ox, oy, s=1.0, fill=LIQ):
    """Conical (Erlenmeyer) flask, neck top-left at (ox,oy). width ~110*s."""
    w, h = 110*s, 120*s
    nx = ox + w/2
    out = glass(f"M {nx-14} {oy} L {nx-14} {oy+28} L {ox} {oy+h} L {ox+w} {oy+h} L {nx+14} {oy+28} L {nx+14} {oy}")
    # liquid
    out = (f'<path d="M {ox+14} {oy+h-30} L {ox+w-14} {oy+h-30} L {ox+w-6} {oy+h-4} '
           f'L {ox+6} {oy+h-4} Z" fill="{fill}"/>') + out
    return out


def filtration(ox, oy):
    """Funnel with filter paper over a conical flask."""
    s = ''
    # funnel (cone) + stem
    fx = ox + 70
    s += glass(f"M {fx-55} {oy} L {fx+55} {oy} L {fx+8} {oy+70} L {fx+8} {oy+110} "
               f"M {fx-8} {oy+70} L {fx-8} {oy+110} M {fx-55} {oy} L {fx-8} {oy+70}")
    # filter paper (lighter triangle inside cone)
    s += (f'<path d="M {fx-46} {oy+6} L {fx+46} {oy+6} L {fx} {oy+66} Z" '
          f'fill="#f2f2fa" stroke="{IND}" stroke-width="2"/>')
    # residue clump
    s += f'<path d="M {fx-14} {oy+40} q 14 -12 28 0 q -4 10 -14 10 q -10 0 -14 -10 Z" fill="{IND}" opacity="0.5"/>'
    # flask catching filtrate
    s += conical(ox+12, oy+120, 1.0)
    # labels
    s += label(fx+120, oy+26, fx+4, oy+44, "Residue")
    s += txt(fx+120, oy+42, "insoluble solid", 11.5, "500", GREY)
    s += label(fx+150, oy+176, ox+70, oy+176, "Filtrate")
    s += txt(fx+150, oy+192, "liquid that", 11.5, "500", GREY)
    s += txt(fx+150, oy+206, "passes through", 11.5, "500", GREY)
    s += txt(ox+10, oy+270, "Filtration", 14, "800", INK)
    s += txt(ox+10, oy+288, "separates an insoluble solid from a liquid", 12, "500", GREY)
    return s


def frac_distillation(ox, oy):
    """Flask + fractionating column + thermometer + condenser + receiver."""
    s = ''
    # round-bottom flask
    cx, cy = ox+60, oy+180
    s += glass(f"M {cx-16} {oy+120} L {cx-16} {oy+150}")   # neck
    s += glass(f"M {cx+16} {oy+120} L {cx+16} {oy+150}")
    s += f'<circle cx="{cx}" cy="{cy}" r="42" fill="none" stroke="{INK}" stroke-width="3"/>'
    s += f'<path d="M {cx-38} {cy+18} a 42 42 0 0 0 76 0 Z" fill="{LIQ}"/>'
    # heat
    s += f'<path d="M {cx-20} {cy+52} q 6 -14 12 0 M {cx-4} {cy+54} q 6 -16 12 0 M {cx+12} {cy+52} q 6 -14 12 0" fill="none" stroke="{IND}" stroke-width="2.4" stroke-linecap="round"/>'
    # fractionating column
    s += glass(f"M {cx-16} {oy+120} L {cx-16} {oy+30} L {cx+16} {oy+30} L {cx+16} {oy+120}")
    for i in range(4):
        yy = oy+44+i*20
        s += f'<path d="M {cx-16} {yy} l 32 8 M {cx+16} {yy+10} l -32 8" stroke="{IND}" stroke-width="1.8" fill="none"/>'
    # thermometer
    s += glass(f"M {cx} {oy+30} L {cx} {oy+6}")
    s += f'<circle cx="{cx}" cy="{oy+4}" r="4" fill="{IND}"/>'
    # bend to condenser
    s += glass(f"M {cx+16} {oy+40} L {cx+70} {oy+40}")
    # condenser (sloping double tube)
    x1, y1, x2, y2 = cx+70, oy+40, cx+190, oy+130
    s += glass(f"M {x1} {y1-10} L {x2} {y2-10} M {x1} {y1+10} L {x2} {y2+10}")
    s += f'<path d="M {x1} {y1-10} L {x1} {y1+10}" stroke="{INK}" stroke-width="3"/>'
    # water jacket hints
    s += f'<path d="M {x1+16} {y1+18} l -10 6 M {x2-8} {y2-24} l 10 -6" stroke="{WATER}" stroke-width="5" stroke-linecap="round"/>'
    # receiver
    s += conical(x2-18, y2+6, 0.72)
    # labels
    s += label(cx+40, oy+8, cx, oy+16, "Thermometer")
    s += label(cx-90, oy+70, cx-16, oy+78, "Fractionating", "end")
    s += txt(cx-90, oy+86, "column", 13.5, "700", INK, "end")
    s += label(x2-10, y1-30, (x1+x2)/2, (y1+y2)/2-10, "Condenser")
    s += label(x2+70, y2+40, x2+8, y2+34, "Distillate")
    s += txt(ox+6, oy+270, "Fractional distillation", 14, "800", INK)
    s += txt(ox+6, oy+288, "miscible liquids, different boiling points", 12, "500", GREY)
    return s


def sep_funnel(ox, oy):
    """Separating funnel with two immiscible layers and a tap."""
    s = ''
    cx = ox+55
    # body (pear shape)
    s += glass(f"M {cx-34} {oy+10} L {cx-34} {oy+60} Q {cx-34} {oy+120} {cx} {oy+120} "
               f"Q {cx+34} {oy+120} {cx+34} {oy+60} L {cx+34} {oy+10}")
    s += glass(f"M {cx-34} {oy+10} L {cx+34} {oy+10}")   # top rim
    # lower (denser) layer
    s += (f'<path d="M {cx-30} {oy+72} Q {cx-30} {oy+116} {cx} {oy+116} '
          f'Q {cx+30} {oy+116} {cx+30} {oy+72} Z" fill="{WATER}"/>')
    # upper (less dense) layer
    s += (f'<path d="M {cx-32} {oy+40} L {cx+32} {oy+40} L {cx+30} {oy+72} '
          f'L {cx-30} {oy+72} Z" fill="{LIQ}"/>')
    # stem + tap
    s += glass(f"M {cx} {oy+120} L {cx} {oy+150}")
    s += f'<rect x="{cx-10}" y="{oy+134}" width="20" height="10" rx="3" fill="{IND}"/>'
    # labels
    s += label(cx+70, oy+50, cx+20, oy+54, "Upper layer")
    s += txt(cx+70, oy+66, "less dense", 11.5, "500", GREY)
    s += label(cx+70, oy+96, cx+22, oy+96, "Lower layer")
    s += txt(cx+70, oy+112, "denser, run off 1st", 11.5, "500", GREY)
    s += txt(ox+2, oy+270, "Separating funnel", 14, "800", INK)
    s += txt(ox+2, oy+288, "two immiscible liquids", 12, "500", GREY)
    return s


def gas_jar(ox, oy, mode, gas):
    """Gas-collection diagram. mode: 'water' | 'up' (denser) | 'down' (less dense).
    Gas jars are drawn empty (gas-filled) with a flow arrow, so they don't read
    as liquids; only the 'over water' trough holds water."""
    s = ''
    cx = ox + 80
    if mode == "water":
        # trough of water
        s += f'<rect x="{ox}" y="{oy+118}" width="160" height="48" rx="5" fill="{WATER}" stroke="{INK}" stroke-width="2.5"/>'
        # inverted jar, mouth dipping into the water
        s += glass(f"M {cx-32} {oy+150} L {cx-32} {oy+40} L {cx+32} {oy+40} L {cx+32} {oy+150}")
        # water still inside the jar, being displaced by the collected gas
        s += f'<rect x="{cx-29}" y="{oy+120}" width="58" height="30" fill="{WATER}"/>'
        # delivery tube under the jar mouth
        s += glass(f"M {ox+10} {oy+96} L {ox+10} {oy+150} L {cx-6} {oy+150}")
        # bubbles of gas rising into the jar
        s += f'<circle cx="{cx-4}" cy="{oy+128}" r="4" fill="#ffffff" stroke="{INK}" stroke-width="1"/>'
        s += f'<circle cx="{cx+10}" cy="{oy+112}" r="3.5" fill="#ffffff" stroke="{INK}" stroke-width="1"/>'
        cap = "Insoluble gas"
    elif mode == "up":   # denser than air -> upright open jar, downward delivery
        s += glass(f"M {cx-32} {oy+40} L {cx-32} {oy+150} L {cx+32} {oy+150} L {cx+32} {oy+40}")
        # delivery tube over the rim and down inside
        s += glass(f"M {cx-62} {oy+22} L {cx} {oy+22} L {cx} {oy+122}")
        s += f'<path d="M {cx} {oy+124} l -8 -14 M {cx} {oy+124} l 8 -14" stroke="{IND}" stroke-width="2.6" fill="none" stroke-linecap="round"/>'
        cap = "Denser than air"
    else:  # less dense -> inverted (closed-top) jar, upward delivery
        s += glass(f"M {cx-32} {oy+150} L {cx-32} {oy+40} L {cx+32} {oy+40} L {cx+32} {oy+150}")
        # delivery tube entering from below and up inside
        s += glass(f"M {cx-62} {oy+170} L {cx} {oy+170} L {cx} {oy+72}")
        s += f'<path d="M {cx} {oy+72} l -8 14 M {cx} {oy+72} l 8 14" stroke="{IND}" stroke-width="2.6" fill="none" stroke-linecap="round"/>'
        cap = "Less dense than air"
    s += txt(cx, oy+192, cap, 13, "800", INK, "middle")
    s += txt(cx, oy+210, gas, 11.5, "500", GREY, "middle")
    return s


def chromatogram(ox, oy):
    """Beaker with solvent, paper, baseline, solvent front, spots + Rf."""
    s = ''
    # beaker
    s += glass(f"M {ox} {oy+40} L {ox} {oy+210} L {ox+230} {oy+210} L {ox+230} {oy+40}")
    s += f'<rect x="{ox+2}" y="{oy+186}" width="226" height="22" fill="{WATER}"/>'  # solvent pool
    # paper strip
    px = ox+40
    s += f'<rect x="{px}" y="{oy+10}" width="150" height="196" fill="#ffffff" stroke="{INK}" stroke-width="2"/>'
    # baseline + solvent front
    base = oy+186
    front = oy+48
    s += f'<line x1="{px}" y1="{base}" x2="{px+150}" y2="{base}" stroke="{GREY}" stroke-width="1.6" stroke-dasharray="5 4"/>'
    s += f'<line x1="{px}" y1="{front}" x2="{px+150}" y2="{front}" stroke="{IND}" stroke-width="1.6" stroke-dasharray="5 4"/>'
    # spots: known (one) + mixture (two)
    s += f'<circle cx="{px+45}" cy="{oy+120}" r="7" fill="{IND}"/>'           # known
    s += f'<circle cx="{px+105}" cy="{oy+120}" r="7" fill="{INK}" opacity="0.75"/>'  # mix lower
    s += f'<circle cx="{px+105}" cy="{oy+78}" r="7" fill="{IND}" opacity="0.6"/>'    # mix upper
    s += f'<circle cx="{px+45}" cy="{base}" r="3.5" fill="{INK}"/>'
    s += f'<circle cx="{px+105}" cy="{base}" r="3.5" fill="{INK}"/>'
    # distance arrows
    s += f'<line x1="{px+170}" y1="{base}" x2="{px+170}" y2="{oy+120}" stroke="{GREY}" stroke-width="1.4" marker-start="url(#a)" marker-end="url(#a)"/>'
    s += f'<line x1="{px+205}" y1="{base}" x2="{px+205}" y2="{front}" stroke="{GREY}" stroke-width="1.4" marker-start="url(#a)" marker-end="url(#a)"/>'
    # labels
    s += txt(px+184, oy+158, "a", 12, "700", GREY)
    s += txt(px+219, oy+120, "b", 12, "700", GREY)
    s += label(px-6, front-2, px+2, front, "Solvent front", "end")
    s += label(px-6, base+22, px+2, base, "Baseline (start)", "end")
    return s


def purity_graph(ox, oy):
    """Melting-point ranges: pure = sharp; impure = broad + lower."""
    s = ''
    s += f'<line x1="{ox}" y1="{oy+70}" x2="{ox+240}" y2="{oy+70}" stroke="{GREY}" stroke-width="1.6"/>'
    s += txt(ox+120, oy+92, "temperature", 11, "600", GREY, "middle")
    # pure: single tick
    s += f'<line x1="{ox+150}" y1="{oy+58}" x2="{ox+150}" y2="{oy+70}" stroke="{IND}" stroke-width="4"/>'
    s += txt(ox+150, oy+48, "pure: sharp", 11.5, "800", IND, "middle")
    # impure: band, lower + wider
    s += f'<rect x="{ox+70}" y="{oy+28}" width="60" height="10" rx="5" fill="{INK}" opacity="0.5"/>'
    s += txt(ox+100, oy+22, "impure: range, lower", 11.5, "800", INK, "middle")
    return s


def page_frame(body, n):
    return f'''<svg viewBox="0 0 {PAGE_W} {PAGE_H}" xmlns="http://www.w3.org/2000/svg" font-family="Inter, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif">
<defs>
 <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="6" flood-color="#1d2430" flood-opacity="0.08"/></filter>
 <marker id="a" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M4 0 L1 4 L4 8 M4 0 L7 4 L4 8" fill="none" stroke="{GREY}" stroke-width="1.2"/></marker>
 <style>
  .card{{fill:#ffffff;stroke:#e7e7ee;stroke-width:1.2;filter:url(#soft)}}
  .sect{{font-size:22px;font-weight:800;fill:#1d2430}}
  .sub{{font-size:12.5px;font-weight:700;fill:#5e6673;letter-spacing:1px}}
 </style>
</defs>
<rect width="{PAGE_W}" height="{PAGE_H}" fill="#f7f7fb"/>
{body}
</svg>'''


# ================================ PAGE 1 ================================
p1 = f'''
<text x="40" y="66" font-size="38" font-weight="800" fill="{INK}">Experimental Chemistry</text>
<rect x="40" y="82" width="246" height="30" rx="15" fill="{TINT}"/>
<text x="56" y="103" font-size="13.5" font-weight="700" fill="{IND}" letter-spacing="1.4">CHEMISTRY · AT A GLANCE</text>
<text x="960" y="70" text-anchor="end" font-size="15" font-weight="600" fill="{GREY}">G3 Chemistry · summary · 1 of 2</text>

{card(40,140,920,316,"Measuring apparatus","PICK THE RIGHT TOOL")}
{trow(70,236,["Measure","Apparatus","Note"],[300,340,240],head=True)}
<line x1="70" y1="244" x2="930" y2="244" stroke="#e4e8f1" stroke-width="1.4"/>
{trow(70,272,["Time","stopwatch",""],[300,340,240],bold=True)}
{trow(70,300,["Temperature","thermometer",""],[300,340,240],bold=True)}
{trow(70,328,["Mass","balance",""],[300,340,240],bold=True)}
{trow(70,356,["Volume of liquid (rough)","measuring cylinder","least accurate"],[300,340,240],bold=True)}
{trow(70,384,["Fixed volume of liquid","pipette","one fixed volume"],[300,340,240],bold=True)}
{trow(70,412,["Any accurate volume","burette","titrations"],[300,340,240],bold=True)}
{infobox(70,424,860,"Accuracy: pipette and burette are more accurate than a measuring cylinder.",22,TINT,"#3b3b86",12.5)}

{card(40,476,920,300,"Drying a gas","PASS IT THROUGH A DRYING AGENT")}
{trow(70,572,["Drying agent","Dries","Cannot dry"],[320,300,260],head=True)}
<line x1="70" y1="580" x2="930" y2="580" stroke="#e4e8f1" stroke-width="1.4"/>
{trow(70,608,["concentrated sulfuric acid","acidic + neutral gases","ammonia"],[320,300,260],bold=True)}
{trow(70,636,["fused calcium chloride","most gases","ammonia"],[320,300,260],bold=True)}
{trow(70,664,["calcium oxide","neutral + basic gases","acidic gases"],[320,300,260],bold=True)}
{infobox(70,676,860,"Exam catch: ammonia is the awkward one. Only calcium oxide can dry ammonia.",30,YEL,YINK,13)}
{infobox(70,714,860,"Calcium oxide cannot dry acidic gases (carbon dioxide, sulfur dioxide, hydrogen chloride).",26,TINT,"#3b3b86",12.5)}

{card(40,796,920,340,"Collecting a gas","CHOOSE BY SOLUBILITY AND DENSITY")}
{gas_jar(90,872,"water","e.g. hydrogen, oxygen")}
{gas_jar(420,872,"up","e.g. carbon dioxide")}
{gas_jar(750,872,"down","e.g. ammonia")}
{infobox(70,1092,860,"A very soluble gas cannot be collected over water: collect it by displacement of air instead.",30,TINT,"#3b3b86",12.5)}

{card(40,1156,920,200,"Following the rate of a reaction","WHEN A GAS IS GIVEN OFF")}
{txt(84,1256,"Volume of gas vs time", 15, "800", INK)}
{txt(84,1278,"gas syringe (or measuring cylinder over water) + stopwatch", 12.5, "500", GREY)}
{txt(540,1256,"Loss of mass vs time", 15, "800", INK)}
{txt(540,1278,"balance: the flask gets lighter as gas escapes", 12.5, "500", GREY)}
'''

# ================================ PAGE 2 ================================
p2 = f'''
<text x="40" y="52" font-size="20" font-weight="800" fill="{INK}">Experimental Chemistry</text>
<text x="960" y="52" text-anchor="end" font-size="15" font-weight="600" fill="{GREY}">G3 Chemistry · summary · 2 of 2</text>

{card(40,70,920,566,"Separating mixtures","MATCH THE METHOD TO THE PROPERTY")}
{apimg("filtration-labelled.png", 48, 150, 300, 300)}
{apimg("fractional-distillation-labelled.png", 352, 146, 300, 320)}
{apimg("separating-funnel-labelled.png", 660, 146, 300, 320)}
{txt(198,476,"Filtration",12.5,"800",INK,"middle")}
{txt(502,476,"Fractional distillation",12.5,"800",INK,"middle")}
{txt(810,476,"Separating funnel",12.5,"800",INK,"middle")}
{trow(70,512,["Mixture","Method"],[300,560],head=True)}
<line x1="70" y1="510" x2="930" y2="510" stroke="#e4e8f1" stroke-width="1.4"/>
{trow(70,538,["Solid + solid","dissolve one, filter, then crystallise (or sublimation)"],[300,560],bold=True)}
{trow(70,566,["Solid + liquid (insoluble)","filtration"],[300,560],bold=True)}
{trow(70,594,["Solid dissolved in liquid","crystallisation / evaporation (solid) or distillation (liquid)"],[300,560],bold=True)}
{trow(70,622,["Liquid + liquid (miscible / immiscible)","fractional distillation / separating funnel"],[300,560],bold=True)}

{card(40,656,920,422,"Paper chromatography and Rf","SEPARATE DISSOLVED SUBSTANCES")}
{apimg("chromatography-labelled.png", 56, 724, 360, 300)}
{txt(430,760,"Rf = distance moved by the substance", 15, "800", INK)}
{txt(430,784,"        distance moved by the solvent front", 15, "800", INK)}
<line x1="430" y1="769" x2="792" y2="769" stroke="{INK}" stroke-width="1.6"/>
{txt(430,814,"= a  ÷  b   ·   always less than 1   ·   no units", 13.5, "600", GREY)}
{infobox(430,838,500,"Same Rf as a known sample (same solvent) = likely the same substance.",30,TINT,"#3b3b86",12.5)}
{infobox(430,878,500,"A pure substance gives a single spot; a mixture gives more than one.",30,TINT,"#3b3b86",12.5)}
{infobox(430,918,500,"Locating agent: makes colourless spots visible so their Rf can be measured.",30,YEL,YINK,12.5)}
{txt(110,1000,"Measure from the baseline to the centre of each spot, not the top of the paper.",12.5,"700","#3b3b86")}

{card(40,1098,920,276,"Purity from melting and boiling points","PURE = SHARP AND FIXED")}
{purity_graph(90,1188)}
{txt(410,1176,"Pure substance", 15, "800", INK)}
{txt(410,1198,"sharp, fixed melting point and boiling point", 12.5, "500", GREY)}
{txt(410,1236,"Impurity", 15, "800", INK)}
{txt(410,1258,"lowers the melting point and spreads it over a range;", 12.5, "500", GREY)}
{txt(410,1276,"raises the boiling point", 12.5, "500", GREY)}
{infobox(70,1320,860,"Why it matters: foodstuffs and medicines must be pure, impurities may be toxic and the dose must be known.",34,TINT,"#3b3b86",12.5)}
'''

os.makedirs(os.path.join(ROOT, "docs/guides"), exist_ok=True)
open(os.path.join(ROOT, "docs/guides/experimental-chemistry-summary-p1.svg"), "w").write(page_frame(p1, 1))
open(os.path.join(ROOT, "docs/guides/experimental-chemistry-summary-p2.svg"), "w").write(page_frame(p2, 2))
print("wrote 2 page SVGs")

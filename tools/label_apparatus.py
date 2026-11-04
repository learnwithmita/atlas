#!/usr/bin/env python3
"""Overlay crisp labels onto a generated apparatus image.

Embeds a raw apparatus JPG and draws leader lines + white-ringed accent dots +
haloed text labels on top (same technique as the Biology gut/villus sheets), so
the labels are always correctly spelled and legible. One config per apparatus.

Usage: python3 tools/label_apparatus.py <name>|all
Renders assets/diagrams/<name>-labelled.png via qlmanage + sips.
"""
import base64, os, subprocess, sys, tempfile

ROOT = "/Users/ramita/Desktop/atlas"
IND, INK, GREY = "#5b5bd6", "#1d2430", "#5e6673"
LEAD = "#2b3240"  # dark leader line, drawn over a white casing so it never vanishes

# label = (text_x, text_y, anchor_px_x, anchor_px_y, "Title", "subtitle", anchor)
#   anchor px are in the image's OWN native pixel space (NAT_W x NAT_H).
CONFIGS = {
    "filtration": {
        "raw": "filtration-raw.jpg", "NAT_W": 2000, "NAT_H": 2000,
        "W": 1280, "H": 820, "IMG_X": 360, "IMG_Y": 110, "IMG_W": 620, "IMG_H": 620,
        "labels": [
            (1030, 235, 1330, 375, "Filter funnel", "", "start"),
            (330, 300, 880, 545, "Filter paper", "", "end"),
            (1030, 345, 1000, 710, "Residue", "insoluble solid", "start"),
            (1030, 540, 1150, 1360, "Conical flask", "", "start"),
            (330, 585, 1000, 1680, "Filtrate", "liquid that passes through", "end"),
        ],
    },
    "measuring-apparatus": {
        "raw": "measuring-apparatus-raw.jpg", "NAT_W": 2000, "NAT_H": 2000,
        "W": 2000, "H": 1700, "IMG_X": 200, "IMG_Y": 20, "IMG_W": 1600, "IMG_H": 1600,
        "labels": [],
        "captions": [
            (496, 1610, "Burette", "reads to 0.05 cm³"),
            (796, 1610, "Pipette", "25.0 cm³, ± 0.05 cm³"),
            (1144, 1610, "Measuring cylinder", "nearest 0.5 to 1 cm³"),
            (1536, 1610, "Gas syringe", "nearest 0.5 to 1 cm³"),
        ],
    },
    "gas-over-water": {
        "raw": "gas-over-water-raw.jpg", "NAT_W": 2000, "NAT_H": 2000,
        "W": 1240, "H": 858, "IMG_X": 210, "IMG_Y": 40, "IMG_W": 820, "IMG_H": 820,
        "horizontal": True,
        "caption": "Displacement of water, for an insoluble gas",
        "caption_y": 812,
        "labels": [
            (1040, 230, 1340, 500, "Gas jar", "", "start"),
            (190, 410, 470, 980, "Delivery tube", "", "end"),
            (190, 710, 600, 1550, "Water", "", "end"),
            (1040, 660, 1700, 1400, "Trough", "", "start"),
        ],
    },
    "gas-downward": {
        "raw": "gas-downward-raw.jpg", "NAT_W": 2000, "NAT_H": 2000,
        "W": 1200, "H": 830, "IMG_X": 190, "IMG_Y": 40, "IMG_W": 820, "IMG_H": 820,
        "horizontal": True,
        "caption": "Downward delivery, for a gas denser than air",
        "caption_y": 790,
        "labels": [
            (1030, 400, 1210, 900, "Gas jar", "", "start"),
            (250, 210, 560, 300, "Delivery tube", "", "end"),
        ],
    },
    "gas-upward": {
        "raw": "gas-upward-raw.jpg", "NAT_W": 2000, "NAT_H": 2000,
        "W": 1560, "H": 890, "IMG_X": 350, "IMG_Y": 40, "IMG_W": 820, "IMG_H": 820,
        "horizontal": True,
        "caption": "Upward delivery, for a gas less dense than air",
        "caption_y": 846,
        "labels": [
            (315, 280, 1000, 470, "Inverted gas jar", "", "end"),
            (315, 560, 590, 1120, "Delivery tube", "", "end"),
            (1210, 370, 1300, 730, "Clamp and stand", "", "start"),
        ],
    },
    "separating-funnel": {
        "raw": "separating-funnel-raw.jpg", "NAT_W": 1493, "NAT_H": 2000,
        "W": 1500, "H": 1300, "IMG_X": 330, "IMG_Y": 70, "IMG_W": 835, "IMG_H": 1120,
        "horizontal": True,
        "labels": [
            (310, 560, 440, 800, "Stand and clamp", "", "end"),
            (310, 975, 770, 1600, "Beaker", "", "end"),
            (1190, 240, 870, 230, "Stopper", "", "start"),
            (1190, 700, 880, 680, "Upper layer", "less dense", "start"),
            (1190, 940, 880, 950, "Lower layer", "denser, run off first", "start"),
            (1190, 1130, 880, 1130, "Tap", "", "start"),
        ],
    },
    "chromatography": {
        "raw": "chromatography-raw.jpg", "NAT_W": 1493, "NAT_H": 2000,
        "W": 1640, "H": 1250, "IMG_X": 440, "IMG_Y": 70, "IMG_W": 835, "IMG_H": 1120,
        "horizontal": True,
        "labels": [
            (410, 210, 450, 300, "Lid", "", "end"),
            (410, 455, 710, 680, "Chromatography paper", "", "end"),
            (410, 955, 730, 1455, "Baseline", "pencil, where spots start", "end"),
            (1310, 360, 730, 625, "Solvent front", "", "start"),
            (1310, 575, 810, 910, "Separated spots", "", "start"),
            (1310, 1030, 950, 1700, "Solvent", "", "start"),
        ],
    },
    "fractional-distillation": {
        "raw": "fractional-distillation-raw.jpg", "NAT_W": 1493, "NAT_H": 2000,
        "W": 1560, "H": 1270, "IMG_X": 360, "IMG_Y": 70, "IMG_W": 858, "IMG_H": 1150,
        "labels": [
            (340, 185, 520, 250, "Thermometer", "", "end"),
            (340, 490, 530, 820, "Fractionating column", "", "end"),
            (340, 850, 470, 1330, "Flask", "the mixture", "end"),
            (340, 980, 518, 1545, "Heat", "", "end"),
            (1240, 470, 895, 730, "Water out", "", "start"),
            (1240, 585, 950, 950, "Condenser", "", "start"),
            (1240, 915, 1053, 1300, "Water in", "", "start"),
            (1240, 1040, 1245, 1600, "Distillate", "", "start"),
        ],
    },
}


def render(name):
    cfg = CONFIGS[name]
    raw = os.path.join(ROOT, "assets/diagrams", cfg["raw"])
    b64 = base64.b64encode(open(raw, "rb").read()).decode()
    W, H = cfg["W"], cfg["H"]
    IX, IY, IW, IH = cfg["IMG_X"], cfg["IMG_Y"], cfg["IMG_W"], cfg["IMG_H"]
    NW, NH = cfg["NAT_W"], cfg["NAT_H"]

    def mx(px): return IX + px / NW * IW
    def my(py): return IY + py / NH * IH

    parts = [f'<rect width="{W}" height="{H}" fill="#ffffff"/>']
    parts.append(f'<image x="{IX}" y="{IY}" width="{IW}" height="{IH}" '
                 f'xlink:href="data:image/jpeg;base64,{b64}"/>')
    horiz = cfg.get("horizontal", False)
    for (tx, ty, apx, apy, title, sub, anchor) in cfg["labels"]:
        ax, ay = mx(apx), my(apy)
        if horiz:
            ty = ay + 7           # label level with its dot -> horizontal leader
        y0 = ty - 7
        # start the leader clear of the text (on the side facing the dot)
        lx = tx - 12 if anchor == "start" else tx + 12
        # white casing under a dark leader, so the line stays visible on any colour
        parts.append(f'<line x1="{lx}" y1="{y0}" x2="{ax:.0f}" y2="{ay:.0f}" '
                     f'stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>')
        parts.append(f'<line x1="{lx}" y1="{y0}" x2="{ax:.0f}" y2="{ay:.0f}" '
                     f'stroke="{LEAD}" stroke-width="2.8"/>')
        parts.append(f'<circle cx="{ax:.0f}" cy="{ay:.0f}" r="8" fill="{IND}" '
                     f'stroke="#ffffff" stroke-width="3.5"/>')
        parts.append(f'<text x="{tx}" y="{ty}" text-anchor="{anchor}" font-size="28" '
                     f'font-weight="800" fill="{INK}" stroke="#ffffff" stroke-width="6" '
                     f'paint-order="stroke" stroke-linejoin="round">{title}</text>')
        if sub:
            parts.append(f'<text x="{tx}" y="{ty+28}" text-anchor="{anchor}" font-size="19" '
                         f'font-weight="600" fill="{GREY}" stroke="#ffffff" stroke-width="5" '
                         f'paint-order="stroke" stroke-linejoin="round">{sub}</text>')
    if cfg.get("caption"):
        cap_y = cfg.get("caption_y", H - 24)
        parts.append(f'<text x="{W/2}" y="{cap_y}" text-anchor="middle" font-size="33" '
                     f'font-weight="800" fill="{INK}">{cfg["caption"]}</text>')
    for (cx, cy, title, sub) in cfg.get("captions", []):
        parts.append(f'<text x="{cx}" y="{cy}" text-anchor="middle" font-size="34" '
                     f'font-weight="800" fill="{INK}">{title}</text>')
        if sub:
            parts.append(f'<text x="{cx}" y="{cy+36}" text-anchor="middle" font-size="24" '
                         f'font-weight="600" fill="#45506a">{sub}</text>')
    svg = (f'<svg viewBox="0 0 {W} {H}" xmlns="http://www.w3.org/2000/svg" '
           f'xmlns:xlink="http://www.w3.org/1999/xlink" '
           f'font-family="Inter, system-ui, -apple-system, sans-serif">' +
           "".join(parts) + '</svg>')
    svg_path = os.path.join(tempfile.gettempdir(), f"{name}-labelled.svg")
    open(svg_path, "w").write(svg)

    tmpd = tempfile.mkdtemp()
    big = max(W, H)
    subprocess.run(["qlmanage", "-t", "-s", str(big * 2), "-o", tmpd, svg_path],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    png_in = os.path.join(tmpd, f"{name}-labelled.svg.png")
    out = os.path.join(ROOT, "assets/diagrams", f"{name}-labelled.png")
    top, left = big - H, big - W   # qlmanage centres content in a big*2 square
    subprocess.run(["sips", "-c", str(H * 2), str(W * 2), "--cropOffset", str(top), str(left),
                    png_in, "--out", out], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print("wrote", out)


if __name__ == "__main__":
    arg = sys.argv[1] if len(sys.argv) > 1 else "filtration"
    names = list(CONFIGS) if arg == "all" else [arg]
    for n in names:
        render(n)

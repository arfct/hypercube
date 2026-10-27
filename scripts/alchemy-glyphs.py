#!/usr/bin/env python3
"""Extracts alchemical symbols from Noto Sans Symbols (OFL) to SVG files, one per code point,
and a contact sheet. Usage: alchemy-glyphs.py <font.ttf|woff2> <outdir> [codepoints.txt]
codepoints.txt lines: HEX;name;caption   (default: the set in SYMBOLS below)."""
import sys, pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen

SYMBOLS = """1F700;quintessence;Quintessence
1F701;air;Air
1F702;fire;Fire
1F703;earth;Earth
1F704;water;Water
1F705;aquafortis;Aquafortis
1F708;aqua-vitae;Aqua vitae
1F70D;sulfur;Sulfur
1F70E;philosophers-sulfur;Philosophers' sulfur
1F714;salt;Salt
1F715;nitre;Nitre
1F716;vitriol;Vitriol
1F71A;gold;Gold
1F71B;silver;Silver
1F71C;iron-ore;Iron ore
1F71F;regulus-of-iron;Regulus of iron
1F720;copper-ore;Copper ore
1F728;verdigris;Verdigris
1F729;tin-ore;Tin ore
1F72A;lead-ore;Lead ore
1F72B;antimony-ore;Antimony ore
1F732;regulus;Regulus
1F738;marcasite;Marcasite
1F73A;arsenic;Arsenic
1F73E;bismuth-ore;Bismuth ore
1F741;quick-lime;Quick lime
1F745;alum;Alum
1F746;oil;Oil
1F747;spirit;Spirit
1F749;gum;Gum
1F74B;powder;Powder
1F74C;calx;Calx
1F74D;tutty;Tutty
1F74E;caput-mortuum;Caput mortuum
1F74F;scepter-of-jove;Scepter of Jove
1F751;trident;Trident
1F753;lodestone;Lodestone
1F757;ashes;Ashes
1F759;brick;Brick
1F75B;amalgam;Amalgam
1F75E;sublimation;Sublimation
1F75F;precipitate;Precipitate
1F760;distill;Distill
1F761;dissolve;Dissolve
1F763;purify;Purify
1F764;putrefaction;Putrefaction
1F765;crucible;Crucible
1F76A;alembic;Alembic
1F76B;bath-of-mary;Bath of Mary
1F76D;retort;Retort
1F76E;hour;Hour
1F76F;night;Night
1F770;day-night;Day and night
1F771;month;Month
263D;moon;Silver (Moon)
263F;mercury;Mercury
2640;venus;Copper (Venus)
2642;mars;Iron (Mars)
2643;jupiter;Tin (Jupiter)
2644;saturn;Lead (Saturn)
2641;antimony;Antimony (Earth)
2648;aries;Calcination
2649;taurus;Congelation
264A;gemini;Fixation
264B;cancer;Solution
264C;leo;Digestion
264D;virgo;Distillation
264E;libra;Sublimation
264F;scorpio;Separation
2650;sagittarius;Ceration
2651;capricorn;Fermentation
2652;aquarius;Multiplication
2653;pisces;Projection"""

def main():
    font_path, out = sys.argv[1], pathlib.Path(sys.argv[2])
    rows = open(sys.argv[3]).read() if len(sys.argv) > 3 else SYMBOLS
    out.mkdir(parents=True, exist_ok=True)
    font = TTFont(font_path); cmap = font.getBestCmap(); glyphs = font.getGlyphSet()
    upm = font["head"].unitsPerEm
    tiles, missing = [], []
    for line in rows.strip().splitlines():
        hexcp, name, caption = line.split(";")
        cp = int(hexcp, 16)
        if cp not in cmap: missing.append((hexcp, caption)); continue
        g = glyphs[cmap[cp]]
        pen = SVGPathPen(glyphs); g.draw(pen); d = pen.getCommands()
        bp = BoundsPen(glyphs); g.draw(bp); x0, y0, x1, y1 = bp.bounds or (0, 0, upm, upm)
        side = max(x1 - x0, y1 - y0) * 1.15; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        vb = f"{cx - side / 2:.0f} {-(cy + side / 2):.0f} {side:.0f} {side:.0f}"
        svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" width="48" height="48">'
               f'<title>{caption} U+{hexcp}</title><path transform="scale(1,-1)" fill="currentColor" d="{d}"/></svg>')
        (out / f"{name}.svg").write_text(svg)
        tiles.append((name, caption, hexcp, vb, d))
    cols = 8; cell = 110
    sheet = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{cols * cell}" height="{(len(tiles) + cols - 1) // cols * cell + 10}" font-family="IBM Plex Mono, monospace" font-size="10">',
             '<rect width="100%" height="100%" fill="#16161D"/>']
    for i, (name, caption, hexcp, vb, d) in enumerate(tiles):
        x, y = (i % cols) * cell, (i // cols) * cell
        sheet.append(f'<svg x="{x + 31}" y="{y + 12}" width="48" height="48" viewBox="{vb}"><path transform="scale(1,-1)" fill="#B7B7FF" d="{d}"/></svg>')
        sheet.append(f'<text x="{x + cell / 2}" y="{y + 78}" fill="#EDEDF6" text-anchor="middle">{caption}</text>')
        sheet.append(f'<text x="{x + cell / 2}" y="{y + 92}" fill="#9B9BB2" text-anchor="middle">U+{hexcp}</text>')
    sheet.append("</svg>")
    (out / "sheet.svg").write_text("\n".join(sheet))
    print(f"{len(tiles)} glyphs to {out}; missing {missing}")

if __name__ == "__main__":
    main()

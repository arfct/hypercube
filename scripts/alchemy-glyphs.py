#!/usr/bin/env python3
"""Extracts alchemical symbols from Noto Sans Symbols (OFL) to SVG files, one per code point,
and a contact sheet. Usage: alchemy-glyphs.py <font.ttf|woff2> <outdir> [codepoints.txt]
The game draws weight 600: pass a static 600 instance of the variable font (fontTools.varLib.instancer).
codepoints.txt lines: HEX;name;caption   (default: the set in SYMBOLS below)."""
import sys, pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen

SYMBOLS = """1F732;aluminum;Aluminum
1F703;ceramic;Ceramic, Clay
1F758;glass;Glass, Quartz
1F757;carbon;Carbon, Graphite
1F749;resin;Resin
1F74C;stone;Stone
2640;copper;Copper
2642;iron;Iron
1F74D;zinc;Zinc
2644;lead;Lead
1F751;tungsten;Tungsten
1F71B;silver;Silver
1F74F;titanium;Titanium
1F74B;regolith;Regolith
1F736;lithium;Lithium
1F74E;scrap;Scrap
1F716;vitriol;Vitriol
1F71A;gold;Gold
1F71F;steel;Steel
1F75B;alloy;Alloy
1F752;carbide;Carbide
1F74A;plastic;Plastic
1F748;propellant;Propellant
1F709;quintessence;Quintessence
1F763;argon;Argon
1F76C;methane;Methane
1F702;hydrogen;Hydrogen
1F700;isotope;Isotope
1F70E;lattice;Lattice
1F747;culture;Culture
2643;tin;Tin (reserved)
263F;mercury;Mercury (reserved)
1F73F;rubber;Rubber (reserved)
1F718;salt;Salt (reserved)"""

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

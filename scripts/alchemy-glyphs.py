#!/usr/bin/env python3
"""Extracts alchemical symbols from Noto Sans Symbols (OFL) to SVG files, one per code point,
and a contact sheet. Usage: alchemy-glyphs.py <font.ttf|woff2> <outdir> [codepoints.txt]
codepoints.txt lines: HEX;name;caption   (default: the set in SYMBOLS below)."""
import sys, pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen

SYMBOLS = """1F745;aluminum;Aluminum, Laterite
1F759;ceramic;Ceramic, Clay
1F742;glass;Glass, Quartz
1F757;carbon;Carbon, Graphite
1F718;compound;Compound
1F749;resin;Resin
1F74D;zinc;Zinc, Sphalerite
2640;copper;Copper, Malachite
1F751;tungsten;Tungsten, Wolframite
2642;iron;Iron, Hematite
1F74F;titanium;Titanium, Titanite
1F736;lithium;Lithium
1F703;regolith;Regolith
1F74E;scrap;Scrap
1F71F;steel;Steel
1F75B;alloy;Alloy
1F752;carbide;Carbide
1F74A;plastic;Plastic
1F73F;rubber;Rubber (reserved)
1F766;cockpit;Cockpit and Kit
1F765;furnace;Furnace
1F763;refinery;Refinery
1F76D;lab;Chemistry Lab
1F702;generator;Generator
1F70F;reactor;Reactor
1F71A;solar;Solar panel
1F753;battery;Battery
1F75C;storage;Storage
1F75D;cargo;Cargo
1F75E;thruster;Thruster
1F764;extractor;Extractor
1F74B;drill;Drill
1F767;foundry;Foundry (planned)
1F700;isotope;Isotope (planned)
1F70E;lattice;Lattice (planned)
1F747;culture;Culture (planned)
1F71B;silver;Silver (reserved)
2643;tin;Tin (reserved)
2644;lead;Lead (reserved)
263F;mercury;Mercury (reserved)"""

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

"""Advance widths of Anybody 850 at five points of the width axis -> src/lib/letters.json, and the two cuts
for link previews -> src/app/og/*.ttf. Needs fonttools and brotli. Run again only when the font changes."""
import json, pathlib
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

web = pathlib.Path(__file__).resolve().parent.parent
fonts = web.parent / "src/view/theme/fonts"
stops = (50, 75, 100, 125, 150)
out = {}
for name in ("anybody-latin.woff2", "anybody-latin-ext.woff2"):
    for i, stop in enumerate(stops):
        font = instantiateVariableFont(TTFont(fonts / name), {"wght": 850, "wdth": stop})
        upm = font["head"].unitsPerEm
        for code, glyph in font.getBestCmap().items():
            out.setdefault(chr(code), [0] * 5)[i] = round(font["hmtx"][glyph][0] * 1000 / upm)
    cut = instantiateVariableFont(TTFont(fonts / name), {"wght": 850, "wdth": 75})
    cut.flavor = None
    cut.save(web / "src/app/og" / name.replace(".woff2", ".ttf"))
(web / "src/lib/letters.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))

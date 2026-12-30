"""One weight of Archivo and of Plus Jakarta Sans for the link previews -> src/app/og/*.ttf (the renderer cannot
read woff2). Needs fonttools and brotli. Run again only when the fonts of the app change."""
import pathlib
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

web = pathlib.Path(__file__).resolve().parent.parent
fonts = web.parent / "src/view/theme/fonts"
for family, weight in (("archivo", 460), ("jakarta", 500)):
    for part in ("latin", "latin-ext"):
        font = TTFont(fonts / f"{family}-{part}.woff2")
        axes = {axis.axisTag: axis.defaultValue for axis in font["fvar"].axes}
        cut = instantiateVariableFont(font, {**axes, "wght": weight})
        cut.flavor = None
        cut.save(web / "src/app/og" / f"{family}-{part}.ttf")

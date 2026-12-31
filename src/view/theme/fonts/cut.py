"""Mona Sans (OFL, https://github.com/github/mona-sans) cut down to the letters the app uses.

    python3 cut.py "MonaSans[wdth,wght].ttf" tapi-sans.woff2

Polish, English and Italian letters, figures and the signs of the interface; both axes stay (width 75-125, weight
200-900). Kerning is taken at weight 700 and normal width and is the same for the whole range: as a variable table it
weighed more than all the letters together. The licence reserves the name "Mona" for the untouched font, so the cut
one is called TAPI Sans. Needs fonttools and brotli."""
import io
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphComponent
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib import instancer

TEXT = ''.join(map(chr, range(0x20, 0x7F)))
TEXT += 'ĄĆĘŁŃÓŚŹŻąćęłńóśźż' + 'ÀÈÉÌÒÙàèéìòù' + 'ÄÖÜßäöüáíúçñ'
TEXT += '\u00a0' + '–—−…·•×°©' + '„”“‘’«»' + '€' + '←→↑↓½'


def plain_figures(font: TTFont) -> None:
    """The font's figures of equal width have a crossed 0 and a 1 with feet, like a code editor. Here they become the
    ordinary 0 and 1 in the middle of the same width, in every weight and width."""
    glyf, hmtx, gvar = font['glyf'], font['hmtx'], font['gvar'].variations
    for name in ('zero', 'one'):
        even = f'{name}.tf'
        room, own = hmtx[even][0], hmtx[name][0]
        part = GlyphComponent()
        part.glyphName, part.flags, part.x, part.y = name, 0x4 | 0x200, round((room - own) / 2), 0
        glyph = Glyph()
        glyph.numberOfContours, glyph.components = -1, [part]
        right = lambda which: {tuple(sorted(v.axes.items())): (v.coordinates[-3] or (0, 0))[0] for v in gvar[which] if v.coordinates[-3] is not None}
        rooms, owns = right(even), right(name)
        gvar[even] = [
            TupleVariation(dict(axes), [(round((rooms.get(axes, 0) - owns.get(axes, 0)) / 2), 0), (0, 0), (rooms.get(axes, 0), 0), (0, 0), (0, 0)])
            for axes in sorted({*rooms, *owns})
        ]
        glyf[even] = glyph
        glyph.recalcBounds(glyf)
        hmtx[even] = (room, glyph.xMin)


def cut(source: str, features: list[str]) -> TTFont:
    font = TTFont(source)
    plain_figures(font)
    options = subset.Options()
    options.layout_features = features
    options.name_IDs = [0, 1, 2, 4, 6, 13, 14]
    options.name_languages = [0x409]
    options.hinting = False
    options.notdef_outline = True
    options.glyph_names = False
    options.retain_gids = False
    options.drop_tables += ['STAT', 'gasp', 'MVAR']
    cutter = subset.Subsetter(options)
    cutter.populate(text=TEXT)
    cutter.subset(font)
    memory = io.BytesIO()
    font.save(memory)
    memory.seek(0)
    return TTFont(memory)


source, out = sys.argv[1:3]
features = ['kern', 'ccmp', 'locl', 'case', 'tnum']
font = cut(source, features)
still = instancer.instantiateVariableFont(cut(source, features), {'wght': 700, 'wdth': 100})
assert font.getGlyphOrder() == still.getGlyphOrder()
font['GPOS'] = still['GPOS']
del font['GDEF']
# Signs the font does not have, drawn with the ones it has: a hyphen that does not break, two narrow spaces.
for table in font['cmap'].tables:
    table.cmap |= {0x2011: table.cmap[0x2D], 0x2009: table.cmap[0x20], 0x202F: table.cmap[0x20]}
for record in font['name'].names:
    if record.nameID in (1, 4):
        record.string = 'TAPI Sans'
    if record.nameID == 6:
        record.string = 'TAPISans'
font.flavor = 'woff2'
font.save(out)
print(len(font.getBestCmap()), 'signs', {tag: len(font.getTableData(tag)) for tag in ('gvar', 'glyf', 'GPOS', 'GSUB')})
print('missing:', [c for c in TEXT if ord(c) not in font.getBestCmap()])

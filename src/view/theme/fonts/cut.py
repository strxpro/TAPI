"""Mona Sans (OFL, https://github.com/github/mona-sans) cut down to the letters the app uses.

    python3 cut.py "MonaSans[wdth,wght].ttf" .

Four still files, tapi-sans-560/700/800/900.woff2, all of one width (96 of 75-125): Polish, English and Italian
letters, figures and the signs of the interface. A phone draws them at once and the letters never change their width.
The licence reserves the name "Mona" for the untouched font, so the cut one is called TAPI Sans.
Needs fonttools and brotli."""
import copy
import io
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

WIDTH = 96
WEIGHTS = {560: 'Text', 700: 'Bold', 800: 'ExtraBold', 900: 'Black'}
TEXT = ''.join(map(chr, range(0x20, 0x7F)))
TEXT += 'ĄĆĘŁŃÓŚŹŻąćęłńóśźż' + 'ÀÈÉÌÒÙàèéìòù' + 'ÄÖÜßäöüáíúçñ'
TEXT += '\u00a0' + '–—−…·•×°©' + '„”“‘’«»' + '€' + '←→↑↓½'


def plain_figures(font: TTFont) -> None:
    """The font's figures of equal width have a crossed 0 and a 1 with feet, like a code editor: a price looks struck
    out. Here they become the ordinary 0 and 1 in the middle of the same width."""
    glyf, hmtx = font['glyf'], font['hmtx']
    for name in ('zero', 'one'):
        even = f'{name}.tf'
        room = hmtx[even][0]
        glyph = copy.deepcopy(glyf[name])
        glyph.recalcBounds(glyf)
        ink = glyph.xMax - glyph.xMin
        # A heavy zero is wider than its place: it gets a little narrower, so that two of them do not touch.
        own, side = hmtx[name]
        free = 2 * min(side, max(24, side - (own - room) // 2))
        k, middle = min(1, (room - free) / ink), (glyph.xMin + glyph.xMax) / 2
        glyph.coordinates = type(glyph.coordinates)([(round((x - middle) * k + room / 2), y) for x, y in glyph.coordinates])
        glyph.recalcBounds(glyf)
        glyf[even] = glyph
        hmtx[even] = (room, glyph.xMin)


def light_kerning(font: TTFont) -> None:
    """Kerning was half of the file. To the nearest 4/1000 em (0.07 px at 17 px) nobody sees a difference, and it packs
    far better."""
    near = lambda v: round(v / 4) * 4 if abs(v) >= 6 else 0
    for lookup in font['GPOS'].table.LookupList.Lookup:
        for table in lookup.SubTable:
            table = getattr(table, 'ExtSubTable', table)
            if table.LookupType != 2:
                continue
            pairs = [r for p in table.PairSet for r in p.PairValueRecord] if table.Format == 1 else [r for c in table.Class1Record for r in c.Class2Record]
            for pair in pairs:
                if pair.Value1 is not None and hasattr(pair.Value1, 'XAdvance'):
                    pair.Value1.XAdvance = near(pair.Value1.XAdvance)


def cut(source: str, weight: int) -> TTFont:
    font = instancer.instantiateVariableFont(TTFont(source), {'wdth': WIDTH, 'wght': weight}, overlap=instancer.OverlapMode.KEEP_AND_SET_FLAGS)
    plain_figures(font)
    options = subset.Options()
    options.layout_features = ['kern', 'ccmp', 'locl', 'case', 'tnum']
    options.name_IDs = [0, 1, 2, 4, 6, 13, 14]
    options.name_languages = [0x409]
    options.hinting = False
    options.notdef_outline = True
    options.glyph_names = False
    options.drop_tables += ['STAT', 'gasp', 'MVAR']
    cutter = subset.Subsetter(options)
    cutter.populate(text=TEXT)
    cutter.subset(font)
    light_kerning(font)
    # Signs the font does not have, drawn with the ones it has: a hyphen that does not break, two narrow spaces.
    for table in font['cmap'].tables:
        table.cmap |= {0x2011: table.cmap[0x2D], 0x2009: table.cmap[0x20], 0x202F: table.cmap[0x20]}
    style = WEIGHTS[weight]
    for record in font['name'].names:
        record.string = {1: 'TAPI Sans', 2: style, 4: f'TAPI Sans {style}', 6: f'TAPISans-{style}'}.get(record.nameID, record.string)
    font['OS/2'].usWeightClass, font['OS/2'].usWidthClass = weight, 5
    font.flavor = 'woff2'
    return font


if __name__ == '__main__':
    source, out = sys.argv[1:3]
    for weight in WEIGHTS:
        font = cut(source, weight)
        memory = io.BytesIO()
        font.save(memory)
        with open(os.path.join(out, f'tapi-sans-{weight}.woff2'), 'wb') as file:
            file.write(memory.getvalue())
        print(weight, len(memory.getvalue()), 'bytes', len(font.getBestCmap()), 'signs', 'missing:', [c for c in TEXT if ord(c) not in font.getBestCmap()])

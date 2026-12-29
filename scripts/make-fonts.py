"""Cuts Anek Latin down to what the website uses: the characters below, weights
400 to 700 and normal width. Run again after adding a character or a weight:
python scripts/make-fonts.py (needs: pip install fonttools brotli)."""
import os
from io import BytesIO
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

SOURCE = 'node_modules/@fontsource-variable/anek-latin/files/anek-latin-'
LATIN = set(range(0x20, 0x7F)) | {
    0xA0, 0xA9, 0xAE, 0xB0, 0xB1, 0xB2, 0xB3, 0xB7, 0xBC, 0xBD, 0xBE, 0xC0, 0xC1, 0xC4, 0xC7, 0xC9, 0xD6, 0xD7, 0xD8, 0xDC,
    0xE0, 0xE1, 0xE4, 0xE7, 0xE8, 0xE9, 0xEB, 0xED, 0xF1, 0xF3, 0xF6, 0xF7, 0xF8, 0xFA, 0xFC,
    0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x2032, 0x2033, 0x2122, 0x2212}


def cut(source, characters, target):
    font = TTFont(SOURCE + source)
    options = Options()
    options.hinting, options.notdef_outline = False, True
    options.layout_features = ['kern', 'liga', 'calt', 'ccmp', 'locl', 'mark', 'mkmk', 'tnum']
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=sorted(characters & set(font.getBestCmap())))
    subsetter.subset(font)
    font.flavor = None
    smaller = BytesIO()
    font.save(smaller)
    smaller.seek(0)
    font = instancer.instantiateVariableFont(TTFont(smaller), {'wght': (400, 700), 'wdth': 100})
    font.flavor = 'woff2'
    font.save(target)
    print(target, os.path.getsize(target), 'bytes, not in font:', [hex(c) for c in sorted(characters - set(font.getBestCmap()))])


os.makedirs('src/fonts', exist_ok=True)
cut('latin-standard-normal.woff2', LATIN, 'src/fonts/anek-latin.woff2')
cut('latin-ext-standard-normal.woff2', {0x20B9}, 'src/fonts/anek-rupee.woff2')

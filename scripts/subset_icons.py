"""Rebuild the icon font with only the icons the app uses (about 1 MB -> a few KB).

    pip install fonttools brotli
    python scripts/subset_icons.py

Run it after using a new icon name; `npm run check:icons` says when that is
needed. It reads every lower-case word in src/ that names an icon, so a few
unused icons are kept, and never one missing.
"""
import re
from pathlib import Path
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / 'public' / 'fonts'
SOURCE = FONTS / '1fd6f9b825b8a510.woff2'  # all of Material Symbols Outlined, weight 400

words = set()
for path in [*(ROOT / 'src').rglob('*.tsx'), *(ROOT / 'src').rglob('*.ts')]:
    words |= set(re.findall(r'[a-z][a-z0-9_]+', path.read_text(encoding='utf-8')))

font = TTFont(SOURCE)
char_of = {name: chr(code) for code, name in font.getBestCmap().items()}
glyph_of = {char: name for name, char in char_of.items()}
kept = set()
for lookup in font['GSUB'].table.LookupList.Lookup:
    for table in lookup.SubTable:
        table = getattr(table, 'ExtSubTable', table)
        if not hasattr(table, 'ligatures'):
            continue
        for first, ligatures in list(table.ligatures.items()):
            keep = []
            for ligature in ligatures:
                name = ''.join(char_of.get(g, '?') for g in [first, *ligature.Component])
                if name in words:
                    keep.append(ligature)
                    kept.add(name)
            if keep:
                table.ligatures[first] = keep
            else:
                del table.ligatures[first]

options = Options()
options.flavor = 'woff2'
options.layout_features = ['*']
options.name_IDs = ['*']
subsetter = Subsetter(options)
subsetter.populate(glyphs=[glyph_of[c] for c in sorted(set(''.join(kept)))])
subsetter.subset(font)
font.flavor = 'woff2'
target = FONTS / 'material-symbols-subset.woff2'
font.save(target)
(FONTS / 'icons.txt').write_text('\n'.join(sorted(kept)) + '\n', encoding='utf-8')
print(f'{len(kept)} icons, {SOURCE.stat().st_size // 1024} KB -> {target.stat().st_size // 1024} KB')

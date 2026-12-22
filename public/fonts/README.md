# Self-hosted fonts

Inter and Space Grotesk were downloaded from Google Fonts CSS; Material Symbols Outlined from the Google Fonts symbols stylesheet. The CSS preserves font declarations and character subsets, replacing external font URLs with local paths. Browsers make no Google font requests.

- Inter: SIL Open Font License (`Inter-OFL.txt`), https://github.com/google/fonts/tree/main/ofl/inter
- Space Grotesk: SIL Open Font License (`SpaceGrotesk-OFL.txt`), https://github.com/google/fonts/tree/main/ofl/spacegrotesk
- Material Symbols: Apache License 2.0 (`MaterialSymbols-LICENSE.txt`), https://github.com/google/material-design-icons

Files are named using the first 16 hexadecimal characters of the source URL's SHA-256 hash. Keep these license notices with redistributions.

## Icons

`material-symbols-subset.woff2` holds only the icons named in `src/` (listed in `icons.txt`), so the browser downloads a few kilobytes instead of a megabyte. After using a new icon, run `python scripts/subset_icons.py`; `npm run check:icons` fails while one is missing. The script reads `1fd6f9b825b8a510.woff2`, the complete font at weight 400; the other weights are no longer loaded.

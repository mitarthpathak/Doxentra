# Third-party notices

Doxentra's own code is under the [ISC License](LICENSE). These files in the repository
were made by others and keep their own licenses.

| Files | Source | License |
| --- | --- | --- |
| Inter, in `public/fonts/` | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/inter) | [SIL Open Font License](public/fonts/Inter-OFL.txt) |
| Space Grotesk, in `public/fonts/` | [Google Fonts](https://github.com/google/fonts/tree/main/ofl/spacegrotesk) | [SIL Open Font License](public/fonts/SpaceGrotesk-OFL.txt) |
| Material Symbols, in `public/fonts/` | [Google](https://github.com/google/material-design-icons) | [Apache License 2.0](public/fonts/MaterialSymbols-LICENSE.txt) |
| `server/data/tessdata/eng.traineddata` | [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast) | [Apache License 2.0](https://github.com/tesseract-ocr/tessdata_fast/blob/main/LICENSE) |

The npm packages are not stored here; `npm install` downloads them. Nearly all are MIT, ISC,
BSD or Apache 2.0. The exception is libvips, used by `sharp` in the server, which is
LGPL-3.0-or-later. Keep its license if you distribute a build that contains it.

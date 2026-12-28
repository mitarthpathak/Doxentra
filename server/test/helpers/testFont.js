// Tests that draw text use this font. Without a matching system font the canvas
// draws nothing at all, and an OCR test then fails for the wrong reason.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GlobalFonts } from '@napi-rs/canvas';

const fonts = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../node_modules/pdfjs-dist/standard_fonts',
);
export const TEST_FONT = '"Doxentra Test Sans"';
for (const style of ['Regular', 'Bold']) {
  if (!GlobalFonts.registerFromPath(path.join(fonts, `LiberationSans-${style}.ttf`), 'Doxentra Test Sans'))
    throw new Error(`Test font ${style} is missing`);
}

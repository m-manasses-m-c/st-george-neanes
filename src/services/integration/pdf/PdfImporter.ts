import type { PdfConversionResult } from './EzPdfConverter';
import { EzPdfConverter } from './EzPdfConverter';
import { isNeanesPdf, NeanesPdfConverter } from './NeanesPdfConverter';
import { readPdfGlyphs } from './PdfGlyphReader';
import type { PdfPage } from './PdfPageModel';

/**
 * Imports a PDF score typeset elsewhere or exported by Neanes / St. George
 * Neane's. Reads the glyphs drawn in the PDF and rebuilds the notation from
 * them; no OCR is involved, so this works for digitally typeset PDFs (SBMuFL /
 * Neanes fonts and EZ fonts).
 */
export class PdfImporter {
  private readonly ezConverter = new EzPdfConverter();
  private readonly neanesConverter = new NeanesPdfConverter();

  public convertPages(pages: PdfPage[]): PdfConversionResult {
    if (isNeanesPdf(pages)) {
      return this.neanesConverter.convert(pages);
    }
    return this.ezConverter.convert(pages);
  }

  public async import(data: Uint8Array): Promise<PdfConversionResult> {
    return this.convertPages(await readPdfGlyphs(data));
  }
}

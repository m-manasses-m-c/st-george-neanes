export interface PdfPageImage {
  jpeg: Uint8Array;
  pixelWidth: number;
  pixelHeight: number;
}

// Writes a PDF with one full-page JPEG per page. Sizes are in points (1/72
// inch), the unit PDF uses.
export function createImagePdf(
  images: readonly PdfPageImage[],
  pageWidth: number,
  pageHeight: number,
): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const offsets: number[] = [];
  let length = 0;

  const write = (part: string | Uint8Array) => {
    const bytes =
      typeof part === 'string' ? encoder.encode(part) : new Uint8Array(part);
    chunks.push(bytes);
    length += bytes.length;
  };
  const writeObject = (
    id: number,
    dictionary: string,
    stream?: string | Uint8Array,
  ) => {
    offsets[id] = length;
    write(`${id} 0 obj\n${dictionary}\n`);
    if (stream !== undefined) {
      write('stream\n');
      write(stream);
      write('\nendstream\n');
    }
    write('endobj\n');
  };

  const width = pageWidth.toFixed(2);
  const height = pageHeight.toFixed(2);
  // Objects 1 and 2 are the catalog and the page list. Each page then takes
  // three: the page, its drawing commands and its image.
  const pageId = (index: number) => 3 + index * 3;

  write('%PDF-1.4\n');
  writeObject(1, '<< /Type /Catalog /Pages 2 0 R >>');
  writeObject(
    2,
    `<< /Type /Pages /Count ${images.length} /Kids [${images
      .map((_, index) => `${pageId(index)} 0 R`)
      .join(' ')}] >>`,
  );
  images.forEach(({ jpeg, pixelWidth, pixelHeight }, index) => {
    const id = pageId(index);
    const drawing = `q ${width} 0 0 ${height} 0 0 cm /Page Do Q`;
    writeObject(
      id,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] ` +
        `/Resources << /XObject << /Page ${id + 2} 0 R >> >> ` +
        `/Contents ${id + 1} 0 R >>`,
    );
    writeObject(id + 1, `<< /Length ${drawing.length} >>`, drawing);
    writeObject(
      id + 2,
      `<< /Type /XObject /Subtype /Image /Width ${pixelWidth} ` +
        `/Height ${pixelHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 ` +
        `/Filter /DCTDecode /Length ${jpeg.length} >>`,
      jpeg,
    );
  });

  const tableStart = length;
  const objectCount = 3 + images.length * 3;
  write(`xref\n0 ${objectCount}\n0000000000 65535 f \n`);
  for (let id = 1; id < objectCount; id++) {
    write(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  write(
    `trailer\n<< /Size ${objectCount} /Root 1 0 R >>\n` +
      `startxref\n${tableStart}\n%%EOF\n`,
  );
  return new Blob(chunks, { type: 'application/pdf' });
}

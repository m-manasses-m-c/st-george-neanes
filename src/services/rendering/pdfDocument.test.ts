import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';

import { createImagePdf } from './pdfDocument';

// Start and end markers of a JPEG. Page sizes do not depend on the picture.
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

describe('createImagePdf', () => {
  it('writes one page of the given size per image', async () => {
    const image = { jpeg, pixelWidth: 10, pixelHeight: 20 };
    const blob = createImagePdf([image, image, image], 595.28, 841.89);
    expect(blob.type).toBe('application/pdf');

    const task = getDocument({
      data: new Uint8Array(await blob.arrayBuffer()),
      // Without this, a wrong offset table would be repaired silently.
      stopAtErrors: true,
    });
    const document = await task.promise;
    expect(document.numPages).toBe(3);
    const page = await document.getPage(3);
    expect(page.view).toEqual([0, 0, 595.28, 841.89]);
    await task.destroy();
  });

  it('points its table at each object', async () => {
    const bytes = new Uint8Array(
      await createImagePdf(
        [{ jpeg, pixelWidth: 10, pixelHeight: 20 }],
        100,
        200,
      ).arrayBuffer(),
    );
    const text = Array.from(bytes, (byte) => String.fromCharCode(byte)).join(
      '',
    );
    const table = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.startsWith('xref', table)).toBe(true);
    const offsets = [...text.slice(table).matchAll(/(\d{10}) 00000 n/g)];
    expect(offsets).toHaveLength(5);
    offsets.forEach(([, offset], index) => {
      expect(text.startsWith(`${index + 1} 0 obj`, Number(offset))).toBe(true);
    });
  });
});

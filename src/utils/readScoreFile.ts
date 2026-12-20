import JSZip from 'jszip';

// The score JSON in a .byzx file, or in the .byzx inside a .byz zip.
export async function readScoreFile(file: Blob & { name: string }) {
  if (file.name.toLowerCase().endsWith('.byz')) {
    const zip = await JSZip.loadAsync(file);
    const scoreFile = zip.file(/\.(byzx)$/)[0];

    if (scoreFile == null) {
      throw new Error('Could not find a .byzx score inside the .byz file.');
    }

    return await scoreFile.async('text');
  }

  return await file.text();
}

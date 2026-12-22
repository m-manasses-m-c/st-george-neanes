import JSZip from 'jszip';

// Packs a score's JSON into a .byz file, the format scores are exchanged in.
export async function createScoreFile(name: string, json: string) {
  const zip = new JSZip();
  zip.file(`${name}.byzx`, json);
  const data = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
  });
  return new File([data], `${name}.byz`, { type: 'application/octet-stream' });
}

import { saveAndroidDocument } from '@/services/ipc/androidDocuments';

// Saves a file for the user: Android's save dialog in the Android app,
// otherwise a browser download. Returns false if the user canceled.
export async function downloadFile(fileName: string, file: Blob) {
  if (window.AndroidDocuments) {
    return saveAndroidDocument(fileName, file);
  }
  const a = document.createElement('a');
  const url = URL.createObjectURL(file);

  a.href = url;
  a.download = fileName;
  a.click();

  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  return true;
}

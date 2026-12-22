import { blobToBase64 } from '@/services/ipc/androidDocuments';

// Whether this device can hand the file to another app, such as WhatsApp or
// email. Browsers allow only some file types; the Android app allows all.
export function canShareFile(file: File) {
  if (window.AndroidDocuments) {
    return window.AndroidDocuments.share !== undefined;
  }
  return navigator.canShare?.({ files: [file] }) ?? false;
}

// Opens the device's share sheet.
export async function shareFile(file: File) {
  if (window.AndroidDocuments?.share) {
    window.AndroidDocuments.share(
      file.name,
      file.type || 'application/octet-stream',
      await blobToBase64(file),
    );
    return;
  }
  try {
    await navigator.share({ files: [file] });
  } catch (error) {
    // The user closed the share sheet.
    if (!(error instanceof DOMException && error.name === 'AbortError')) {
      throw error;
    }
  }
}

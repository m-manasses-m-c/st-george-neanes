declare global {
  interface Window {
    AndroidDocuments?: {
      fontScale?(): number;
      save(name: string, type: string, data: string): void;
      print(): void;
      // Added with self-updating (app version 2); older apps lack them.
      ready?(): void;
      restart?(): void;
      // Added in app version 3.
      share?(name: string, type: string, data: string): void;
      keepScreenOn?(on: boolean): void;
      fullScreen?(on: boolean): void;
    };
  }
}

export function blobToBase64(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(file);
  });
}

let saving = false;
export async function saveAndroidDocument(name: string, file: Blob) {
  if (saving) {
    return false;
  }
  saving = true;
  try {
    const data = await blobToBase64(file);
    return await new Promise<boolean>((resolve, reject) => {
      const finish = (event: Event) => {
        const status = (event as CustomEvent<string>).detail;
        if (status === 'error') {
          reject(new Error());
        } else {
          resolve(status === 'saved');
        }
      };
      window.addEventListener('android-save', finish, { once: true });
      window.AndroidDocuments!.save(
        name,
        file.type || 'application/octet-stream',
        data,
      );
    });
  } finally {
    saving = false;
  }
}

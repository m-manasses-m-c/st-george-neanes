// The score library on the home page, kept in the browser's IndexedDB.
// Document names and folders live in small records so the home page lists
// quickly; each score's JSON is stored separately and read when opened.
import type {
  LibraryContents,
  LibraryDocument,
  LibraryFolder,
} from './LibraryTree';
import {
  canMoveFolder,
  cleanName,
  folderContents,
  siblingNames,
  uniqueName,
} from './LibraryTree';

const DB_NAME = 'st-george-library';
const FOLDERS = 'folders';
const DOCUMENTS = 'documents';
const CONTENTS = 'contents';

let database: Promise<IDBDatabase> | null = null;

function open() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore(FOLDERS, { keyPath: 'id' });
      db.createObjectStore(DOCUMENTS, { keyPath: 'id' });
      db.createObjectStore(CONTENTS);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      database = null;
      reject(request.error);
    };
  });
  return database;
}

function done(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () =>
      reject(transaction.error ?? new Error('Library transaction failed'));
  });
}

function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

const changes = new EventTarget();

function changed() {
  changes.dispatchEvent(new Event('change'));
}

// Calls `listener` whenever the library changes, from any part of the app.
export function onLibraryChange(listener: () => void) {
  changes.addEventListener('change', listener);
  return () => changes.removeEventListener('change', listener);
}

export async function listLibrary(): Promise<LibraryContents> {
  const db = await open();
  const transaction = db.transaction([FOLDERS, DOCUMENTS]);
  const [folders, documents] = await Promise.all([
    result(transaction.objectStore(FOLDERS).getAll()),
    result(transaction.objectStore(DOCUMENTS).getAll()),
  ]);
  return {
    folders: folders as LibraryFolder[],
    documents: documents as LibraryDocument[],
  };
}

export async function createFolder(name: string, parentId: string | null) {
  const contents = await listLibrary();
  const now = Date.now();
  const folder: LibraryFolder = {
    id: crypto.randomUUID(),
    name: uniqueName(
      cleanName(name),
      siblingNames(contents, parentId, 'folder'),
    ),
    parentId,
    createdAt: now,
    updatedAt: now,
  };
  const db = await open();
  const transaction = db.transaction(FOLDERS, 'readwrite');
  transaction.objectStore(FOLDERS).put(folder);
  await done(transaction);
  changed();
  return folder;
}

export async function createDocument(
  name: string,
  folderId: string | null,
  data: string,
  isRuleset = false,
) {
  const contents = await listLibrary();
  const now = Date.now();
  const document: LibraryDocument = {
    id: crypto.randomUUID(),
    name: uniqueName(
      cleanName(name),
      siblingNames(contents, folderId, 'document'),
    ),
    folderId,
    createdAt: now,
    updatedAt: now,
    size: data.length,
    isRuleset,
  };
  const db = await open();
  const transaction = db.transaction([DOCUMENTS, CONTENTS], 'readwrite');
  transaction.objectStore(DOCUMENTS).put(document);
  transaction.objectStore(CONTENTS).put(data, document.id);
  await done(transaction);
  changed();
  return document;
}

export async function getDocument(id: string) {
  const db = await open();
  return (await result(
    db.transaction(DOCUMENTS).objectStore(DOCUMENTS).get(id),
  )) as LibraryDocument | undefined;
}

export async function readDocument(id: string) {
  const db = await open();
  const data = await result(
    db.transaction(CONTENTS).objectStore(CONTENTS).get(id),
  );
  if (typeof data !== 'string') {
    throw new Error('This score is no longer in the library.');
  }
  return data;
}

// Saves a newer version of a score. Returns false if the document was
// deleted from the library in the meantime.
export async function writeDocument(id: string, data: string) {
  const db = await open();
  const transaction = db.transaction([DOCUMENTS, CONTENTS], 'readwrite');
  const documents = transaction.objectStore(DOCUMENTS);
  const document = (await result(documents.get(id))) as
    LibraryDocument | undefined;
  if (document == null) {
    transaction.abort();
    return false;
  }
  documents.put({ ...document, updatedAt: Date.now(), size: data.length });
  transaction.objectStore(CONTENTS).put(data, id);
  await done(transaction);
  changed();
  return true;
}

export async function renameItem(
  kind: 'folder' | 'document',
  id: string,
  name: string,
) {
  const contents = await listLibrary();
  const db = await open();
  const storeName = kind === 'folder' ? FOLDERS : DOCUMENTS;
  const transaction = db.transaction(storeName, 'readwrite');
  const store = transaction.objectStore(storeName);
  const item = (await result(store.get(id))) as LibraryFolder & LibraryDocument;
  const parentId = kind === 'folder' ? item.parentId : item.folderId;
  item.name = uniqueName(
    cleanName(name),
    siblingNames(contents, parentId, kind, id),
  );
  item.updatedAt = Date.now();
  store.put(item);
  await done(transaction);
  changed();
  return item.name;
}

// Moves folders and documents into `targetId` (null: the top level). A
// folder that would end up inside itself is left where it is.
export async function moveItems(
  items: { kind: 'folder' | 'document'; id: string }[],
  targetId: string | null,
) {
  const contents = await listLibrary();
  const db = await open();
  const transaction = db.transaction([FOLDERS, DOCUMENTS], 'readwrite');
  for (const { kind, id } of items) {
    if (kind === 'folder') {
      const folder = contents.folders.find((item) => item.id === id);
      if (
        folder == null ||
        folder.parentId === targetId ||
        !canMoveFolder(contents.folders, id, targetId)
      ) {
        continue;
      }
      folder.name = uniqueName(
        folder.name,
        siblingNames(contents, targetId, 'folder', id),
      );
      folder.parentId = targetId;
      transaction.objectStore(FOLDERS).put(folder);
    } else {
      const document = contents.documents.find((item) => item.id === id);
      if (document == null || document.folderId === targetId) {
        continue;
      }
      document.name = uniqueName(
        document.name,
        siblingNames(contents, targetId, 'document', id),
      );
      document.folderId = targetId;
      transaction.objectStore(DOCUMENTS).put(document);
    }
  }
  await done(transaction);
  changed();
}

export async function duplicateDocument(id: string) {
  const document = await getDocument(id);
  if (document == null) {
    throw new Error('This score is no longer in the library.');
  }
  return await createDocument(
    document.name,
    document.folderId,
    await readDocument(id),
    document.isRuleset,
  );
}

// Deletes the items, and everything inside deleted folders. Returns the ids
// of every document removed.
export async function deleteItems(
  items: { kind: 'folder' | 'document'; id: string }[],
) {
  const contents = await listLibrary();
  const folderIds = new Set<string>();
  const documentIds = new Set<string>();
  for (const { kind, id } of items) {
    if (kind === 'folder') {
      const removed = folderContents(contents, id);
      removed.folderIds.forEach((folderId) => folderIds.add(folderId));
      removed.documentIds.forEach((docId) => documentIds.add(docId));
    } else {
      documentIds.add(id);
    }
  }
  const db = await open();
  const transaction = db.transaction(
    [FOLDERS, DOCUMENTS, CONTENTS],
    'readwrite',
  );
  folderIds.forEach((id) => transaction.objectStore(FOLDERS).delete(id));
  documentIds.forEach((id) => {
    transaction.objectStore(DOCUMENTS).delete(id);
    transaction.objectStore(CONTENTS).delete(id);
  });
  await done(transaction);
  changed();
  return [...documentIds];
}

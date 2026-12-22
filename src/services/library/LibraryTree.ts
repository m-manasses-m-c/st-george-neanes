// Folder and document bookkeeping for the score library on the home page.
// Pure functions over plain records, so the storage layer stays thin.

export interface LibraryFolder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface LibraryDocument {
  isRuleset?: boolean;
  id: string;
  name: string;
  folderId: string | null;
  createdAt: number;
  updatedAt: number;
  size: number;
}

export interface LibraryContents {
  folders: LibraryFolder[];
  documents: LibraryDocument[];
}

export type LibrarySort = 'updated' | 'name';

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export function compareNames(a: string, b: string) {
  return collator.compare(a, b);
}

// A file name without the score or PDF extension, used as a document name.
export function documentNameFromFile(fileName: string) {
  return fileName.replace(/\.(byzx?|pdf)$/i, '').trim();
}

export function cleanName(name: string) {
  return name.replace(/\s+/g, ' ').trim();
}

// The folders from the top of the library down to `folderId`, inclusive.
export function folderPath(
  folders: LibraryFolder[],
  folderId: string | null,
): LibraryFolder[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const path: LibraryFolder[] = [];
  const seen = new Set<string>();
  let current = folderId == null ? undefined : byId.get(folderId);
  while (current != null && !seen.has(current.id)) {
    seen.add(current.id);
    path.unshift(current);
    current = current.parentId == null ? undefined : byId.get(current.parentId);
  }
  return path;
}

// `folderId` and every folder inside it, at any depth.
export function folderAndDescendants(
  folders: LibraryFolder[],
  folderId: string,
): Set<string> {
  const result = new Set([folderId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const folder of folders) {
      if (
        folder.parentId != null &&
        result.has(folder.parentId) &&
        !result.has(folder.id)
      ) {
        result.add(folder.id);
        grew = true;
      }
    }
  }
  return result;
}

// A folder cannot be moved into itself or into one of its own subfolders.
export function canMoveFolder(
  folders: LibraryFolder[],
  folderId: string,
  targetParentId: string | null,
) {
  return (
    targetParentId == null ||
    !folderAndDescendants(folders, folderId).has(targetParentId)
  );
}

// Everything that deleting a folder removes along with it.
// Rulesets are excluded because they are managed separately from score folders.
export function folderContents(contents: LibraryContents, folderId: string) {
  const folderIds = folderAndDescendants(contents.folders, folderId);
  return {
    folderIds,
    documentIds: contents.documents
      .filter(
        (doc) =>
          !doc.isRuleset && doc.folderId != null && folderIds.has(doc.folderId),
      )
      .map((doc) => doc.id),
  };
}

// `name`, or `name (2)`, `name (3)`, ... if a sibling already uses it.
export function uniqueName(name: string, siblingNames: Iterable<string>) {
  const taken = new Set(
    Array.from(siblingNames, (sibling) => sibling.toLocaleLowerCase()),
  );
  if (!taken.has(name.toLocaleLowerCase())) {
    return name;
  }
  const base = name.replace(/ \(\d+\)$/, '');
  for (let n = 2; ; n++) {
    const candidate = `${base} (${n})`;
    if (!taken.has(candidate.toLocaleLowerCase())) {
      return candidate;
    }
  }
}

export function siblingNames(
  contents: LibraryContents,
  parentId: string | null,
  kind: 'folder' | 'document',
  exceptId?: string,
) {
  const items: { id: string; name: string }[] =
    kind === 'folder'
      ? contents.folders.filter((folder) => folder.parentId === parentId)
      : contents.documents.filter((doc) => doc.folderId === parentId);
  return items.filter((item) => item.id !== exceptId).map((item) => item.name);
}

function sortItems<T extends { name: string; updatedAt: number }>(
  items: T[],
  sort: LibrarySort,
) {
  return [...items].sort((a, b) =>
    sort === 'name'
      ? compareNames(a.name, b.name)
      : b.updatedAt - a.updatedAt || compareNames(a.name, b.name),
  );
}

// What one folder shows on the home page: its subfolders first, then its
// score documents (excluding interpretation rulesets).
export function folderListing(
  contents: LibraryContents,
  folderId: string | null,
  sort: LibrarySort,
): LibraryContents {
  return {
    folders: sortItems(
      contents.folders.filter((folder) => folder.parentId === folderId),
      sort,
    ),
    documents: sortItems(
      contents.documents.filter(
        (doc) => !doc.isRuleset && doc.folderId === folderId,
      ),
      sort,
    ),
  };
}

function normalizeForSearch(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}

// Folders and score documents anywhere in the library whose name contains
// every word of the query, ignoring case and accents. Interpretation rulesets
// are excluded from home page search results.
export function searchLibrary(
  contents: LibraryContents,
  query: string,
  sort: LibrarySort,
): LibraryContents {
  const words = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  const matches = (name: string) => {
    const text = normalizeForSearch(name);
    return words.every((word) => text.includes(word));
  };
  return {
    folders: sortItems(
      contents.folders.filter((folder) => matches(folder.name)),
      sort,
    ),
    documents: sortItems(
      contents.documents.filter((doc) => !doc.isRuleset && matches(doc.name)),
      sort,
    ),
  };
}

// All interpretation ruleset documents in the library, sorted by name.
export function listRulesets(contents: LibraryContents): LibraryDocument[] {
  return sortItems(
    contents.documents.filter((doc) => doc.isRuleset === true),
    'name',
  );
}

// Each folder with its depth, in tree order, for the "Move to" list.
export function folderTree(folders: LibraryFolder[]) {
  const result: { folder: LibraryFolder; depth: number }[] = [];
  const visit = (parentId: string | null, depth: number) => {
    for (const folder of sortItems(
      folders.filter((item) => item.parentId === parentId),
      'name',
    )) {
      result.push({ folder, depth });
      visit(folder.id, depth + 1);
    }
  };
  visit(null, 0);
  return result;
}

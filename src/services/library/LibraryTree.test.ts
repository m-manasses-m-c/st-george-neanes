import { describe, expect, it } from 'vitest';

import type {
  LibraryContents,
  LibraryDocument,
  LibraryFolder,
} from './LibraryTree';
import {
  canMoveFolder,
  documentNameFromFile,
  folderContents,
  folderListing,
  folderPath,
  folderTree,
  listRulesets,
  searchLibrary,
  uniqueName,
} from './LibraryTree';

function folder(
  id: string,
  parentId: string | null,
  name = id,
  updatedAt = 0,
): LibraryFolder {
  return { id, name, parentId, createdAt: 0, updatedAt };
}

function doc(
  id: string,
  folderId: string | null,
  name = id,
  updatedAt = 0,
  isRuleset = false,
): LibraryDocument {
  return { id, name, folderId, createdAt: 0, updatedAt, size: 0, isRuleset };
}

// Library
//   Vespers
//     Psalms
//       Lord I have cried
//   Lessons
//     Lesson 1
//   Megalinarion
const library: LibraryContents = {
  folders: [
    folder('vespers', null, 'Vespers'),
    folder('psalms', 'vespers', 'Psalms'),
    folder('lessons', null, 'Lessons'),
  ],
  documents: [
    doc('cried', 'psalms', 'Lord I have cried', 5),
    doc('lesson1', 'lessons', 'Lesson 1', 3),
    doc('megalinarion', null, 'Megalinário da Entrada', 9),
  ],
};

describe('LibraryTree', () => {
  it('gives the path from the top of the library to a folder', () => {
    expect(folderPath(library.folders, 'psalms').map((f) => f.id)).toEqual([
      'vespers',
      'psalms',
    ]);
    expect(folderPath(library.folders, null)).toEqual([]);
  });

  it('never moves a folder into itself or its own subfolders', () => {
    expect(canMoveFolder(library.folders, 'vespers', 'psalms')).toBe(false);
    expect(canMoveFolder(library.folders, 'vespers', 'vespers')).toBe(false);
    expect(canMoveFolder(library.folders, 'psalms', 'lessons')).toBe(true);
    expect(canMoveFolder(library.folders, 'psalms', null)).toBe(true);
  });

  it('finds everything a folder deletion removes, at any depth', () => {
    const { folderIds, documentIds } = folderContents(library, 'vespers');
    expect([...folderIds].sort()).toEqual(['psalms', 'vespers']);
    expect(documentIds).toEqual(['cried']);
  });

  it('numbers a name that a sibling already uses', () => {
    expect(uniqueName('Lesson', ['Lesson 1'])).toBe('Lesson');
    expect(uniqueName('Lesson 1', ['lesson 1'])).toBe('Lesson 1 (2)');
    expect(uniqueName('Lesson 1 (2)', ['Lesson 1 (2)', 'Lesson 1 (3)'])).toBe(
      'Lesson 1 (4)',
    );
  });

  it('names a document after its file, without the extension', () => {
    expect(documentNameFromFile('Lição 1.pdf')).toBe('Lição 1');
    expect(documentNameFromFile('Hymn.BYZ')).toBe('Hymn');
    expect(documentNameFromFile('Hymn.byzx')).toBe('Hymn');
    expect(documentNameFromFile('notes.txt')).toBe('notes.txt');
  });

  it('lists a folder with subfolders first, sorted by name or recency', () => {
    const top = folderListing(library, null, 'name');
    expect(top.folders.map((f) => f.id)).toEqual(['lessons', 'vespers']);
    expect(top.documents.map((d) => d.id)).toEqual(['megalinarion']);

    const contents: LibraryContents = {
      folders: [],
      documents: [doc('a', null, 'A', 1), doc('b', null, 'B', 2)],
    };
    expect(
      folderListing(contents, null, 'updated').documents.map((d) => d.id),
    ).toEqual(['b', 'a']);
  });

  it('searches every folder, ignoring case and accents', () => {
    const found = searchLibrary(library, 'megalinario', 'name');
    expect(found.documents.map((d) => d.id)).toEqual(['megalinarion']);
    expect(searchLibrary(library, 'LORD cried', 'name').documents).toHaveLength(
      1,
    );
    expect(
      searchLibrary(library, 'psa', 'name').folders.map((f) => f.id),
    ).toEqual(['psalms']);
  });

  it('lays out the folder tree in order with depths', () => {
    expect(
      folderTree(library.folders).map(({ folder, depth }) => [
        folder.id,
        depth,
      ]),
    ).toEqual([
      ['lessons', 0],
      ['vespers', 0],
      ['psalms', 1],
    ]);
  });

  describe('hiding interpretation rulesets from the homepage', () => {
    const mixed: LibraryContents = {
      folders: [
        folder('vespers', null, 'Vespers'),
        folder('psalms', 'vespers', 'Psalms'),
        folder('rulesOnlyFolder', null, 'Empty Folder'),
      ],
      documents: [
        doc('score-root', null, 'Root Score', 10, false),
        doc('rule-root', null, 'Patriarchal Rules', 20, true),
        doc('score-psalms', 'psalms', 'Psalm 103', 5, false),
        doc('rule-psalms', 'psalms', 'Psalms Rules', 30, true),
        doc('rule-empty-folder', 'rulesOnlyFolder', 'Hidden Rules', 15, true),
      ],
    };

    it('excludes rulesets from homepage folder listings at root and in subfolders', () => {
      const rootByName = folderListing(mixed, null, 'name');
      expect(rootByName.documents.map((d) => d.id)).toEqual(['score-root']);

      const rootByUpdated = folderListing(mixed, null, 'updated');
      expect(rootByUpdated.documents.map((d) => d.id)).toEqual(['score-root']);

      const psalms = folderListing(mixed, 'psalms', 'name');
      expect(psalms.documents.map((d) => d.id)).toEqual(['score-psalms']);
    });

    it('treats a library or folder containing only rulesets as empty on the homepage', () => {
      const rulesetsOnly: LibraryContents = {
        folders: [],
        documents: [
          doc('r1', null, 'Mount Athos', 10, true),
          doc('r2', null, 'Constantinople', 20, true),
        ],
      };
      const root = folderListing(rulesetsOnly, null, 'updated');
      expect(root.folders).toEqual([]);
      expect(root.documents).toEqual([]);

      const hiddenFolder = folderListing(mixed, 'rulesOnlyFolder', 'name');
      expect(hiddenFolder.folders).toEqual([]);
      expect(hiddenFolder.documents).toEqual([]);
    });

    it('excludes rulesets from homepage search results even when names match', () => {
      const ruleSearch = searchLibrary(mixed, 'Rules', 'name');
      expect(ruleSearch.documents).toEqual([]);

      const psalmSearch = searchLibrary(mixed, 'Psalm', 'name');
      expect(psalmSearch.folders.map((f) => f.id)).toEqual(['psalms']);
      expect(psalmSearch.documents.map((d) => d.id)).toEqual(['score-psalms']);
    });

    it('excludes rulesets from folderContents counts and folder deletion targets', () => {
      const vespers = folderContents(mixed, 'vespers');
      expect([...vespers.folderIds].sort()).toEqual(['psalms', 'vespers']);
      expect(vespers.documentIds).toEqual(['score-psalms']);

      const emptyFolder = folderContents(mixed, 'rulesOnlyFolder');
      expect([...emptyFolder.folderIds]).toEqual(['rulesOnlyFolder']);
      expect(emptyFolder.documentIds).toEqual([]);
    });

    it('lists all rulesets sorted by name separately from scores', () => {
      expect(listRulesets(mixed).map((d) => d.id)).toEqual([
        'rule-empty-folder',
        'rule-root',
        'rule-psalms',
      ]);
      expect(listRulesets(library)).toEqual([]);
    });
  });
});

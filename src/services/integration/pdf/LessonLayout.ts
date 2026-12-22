import {
  type DropCapElement,
  MartyriaElement,
  ModeKeyElement,
  NoteElement,
  type ScoreElement,
  TextBoxElement,
} from '@/models/Element';
import type { MeasureBar } from '@/models/Neumes';
import { BUILT_IN_PARAGRAPH_STYLE_IDS as styles } from '@/models/ParagraphStyle';
import {
  NeumeMappingService,
  type SbmuflGlyphName,
} from '@/services/NeumeMappingService';

/** Ink box in page points, with y increasing downward. */
export interface Sign {
  glyphs: string[];
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  baseline: number;
  standalone: boolean;
}

export interface TextChar {
  c: string;
  font: string;
  x0: number;
  x1: number;
  y: number;
  size: number;
  isDropCap?: boolean;
}

interface DecodedPage {
  signs: Sign[];
  text: TextChar[];
  neumeSize: number;
}

interface Row {
  signs: Sign[];
  chars: TextChar[];
  dropCaps: TextChar[];
  y: number;
  math: boolean;
  lyrics: boolean;
}

function rowsOf(page: DecodedPage) {
  const rows: Row[] = [];
  const dropCapChars = page.text.filter((char) => char.isDropCap);
  const items = [
    ...page.signs.map((sign) => ({ y: sign.baseline, sign })),
    ...page.text
      .filter((char) => !char.isDropCap)
      .map((char) => ({ y: char.y, char })),
  ].sort((a, b) => a.y - b.y);
  for (const item of items) {
    let row = rows.at(-1);
    // Word stacks the numerator and denominator on separate baselines.
    const tolerance =
      'char' in item && (/math/i.test(item.char.font) || row?.math)
        ? item.char.size
        : (page.neumeSize || 16) * 0.15;
    if (!row || item.y - row.y > tolerance) {
      const lyrics =
        !!row?.signs.length &&
        item.y - row.y < page.neumeSize * 1.4 &&
        'char' in item &&
        item.char.size < page.neumeSize * 0.85;
      row = {
        y: item.y,
        signs: [],
        chars: [],
        dropCaps: [],
        math: false,
        lyrics,
      };
      rows.push(row);
    }
    if ('sign' in item) {
      row.signs.push(item.sign);
    } else {
      row.chars.push(item.char);
      row.math ||= /math/i.test(item.char.font);
    }
  }
  for (const row of rows) {
    row.chars.sort((a, b) => a.x0 - b.x0);
    row.signs.sort((a, b) => a.x0 - b.x0);
  }
  const filteredRows = rows.filter(
    (r) => r.signs.length || r.chars.some((c) => c.c.trim()),
  );
  const musicRows = filteredRows.filter((r) => r.signs.length > 0);
  const neumeSize = page.neumeSize || 16;
  for (const dc of dropCapChars) {
    const top = dc.y - dc.size * 0.85;
    const target = musicRows.find(
      (r) =>
        dc.x0 <= r.signs[0].x0 &&
        top <= r.y + neumeSize * 0.35 &&
        dc.y >= r.y - neumeSize,
    );
    if (target != null) {
      target.dropCaps.push(dc);
    }
  }
  for (const row of musicRows) {
    row.dropCaps.sort((a, b) => a.x0 - b.x0);
  }
  return filteredRows;
}

function readText(chars: TextChar[]) {
  let text = '';
  for (const [i, char] of chars.entries()) {
    const prev = chars[i - 1];
    if (
      prev &&
      (char.x0 - prev.x1 > char.size * 0.16 ||
        (/math/i.test(char.font) && !/math/i.test(prev.font)))
    ) {
      text += ' ';
    }
    text += /math/i.test(char.font) ? char.c.normalize('NFKC') : char.c;
  }
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*\u2044\s*/g, '\u2044');
}

function isDouble(sign: Sign) {
  return sign.glyphs.some((g) => /^barline(Short)?Double/.test(g));
}

function box(content: string, style: string) {
  const element = new TextBoxElement();
  element.content = content;
  element.paragraphStyleId = style;
  return element;
}

interface Cluster {
  x: number;
  elements: ScoreElement[];
}

export function convertLesson(
  pages: DecodedPage[],
  buildLine: (signs: Sign[]) => Cluster[],
  chooseKey: (unit: ScoreElement[]) => ModeKeyElement | null,
  buildDropCaps?: (chars: TextChar[]) => DropCapElement[],
): ScoreElement[] | null {
  const rows = pages.flatMap(rowsOf);
  const music = rows.filter((r) => r.signs.length);
  const prose = rows.filter(
    (r) => !r.signs.length && r.chars.some((c) => /\p{L}/u.test(c.c)),
  );
  // Lyrics and ordinary chant headings alone are not lesson evidence.
  const labeled = music.filter((r) =>
    r.chars.some((c) => /\d/.test(c.c) && c.x0 < r.signs[0].x0),
  );
  const equivalents = music.some((r) => r.chars.some((c) => c.c === '='));
  const exercises =
    labeled.length >= 2 || labeled.some((r) => r.signs.some(isDouble));
  const examples =
    music.some((r) => r.signs.slice(1, -1).some(isDouble)) &&
    !prose.some((r) => r.lyrics);
  if (!prose.length || !(equivalents || exercises || examples)) {
    return null;
  }

  const sizes = prose
    .flatMap((r) => r.chars.map((c) => c.size))
    .sort((a, b) => a - b);
  const bodySize = sizes[Math.floor(sizes.length / 2)];
  const result: ScoreElement[] = [];
  let exercise = '';
  let group: ScoreElement[] = [];
  let example = 0;
  let equivalent = false;
  let rowCaptions: string[] = [];
  const finish = (label = exercise) => {
    if (group.some((e) => e instanceof NoteElement)) {
      const title = box(
        label || (equivalent ? '= ' : '') + '#' + ++example,
        styles.Section,
      );
      title.runningMarkerRole = 'section';
      let key = chooseKey(group);
      if (key == null) {
        // An example with no starting martyria is a rhythm exercise. A
        // labeled sign (such as an interval table entry) keeps sounding
        // from Pa so its interval can be heard.
        key = new ModeKeyElement();
        key.rhythmOnly = !label;
      }
      result.push(title, key, ...group);
      const caption = rowCaptions.shift();
      if (caption) {
        result.push(box(caption, styles.Annotation));
      }
    }
    group = [];
    exercise = '';
    equivalent = false;
  };
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const { signs, chars, dropCaps } = rows[rowIndex];
    if (!signs.length) {
      finish();
      const heading =
        chars.filter((c) => c.c.trim()).every((c) => /bold/i.test(c.font)) ||
        chars.some((c) => c.size > bodySize * 1.15);
      result.push(
        box(
          readText(chars),
          heading
            ? result.length
              ? styles.Section
              : styles.Title
            : styles.DefaultText,
        ),
      );
      continue;
    }
    const label = readText(
      chars.filter((c) => c.x0 < signs[0].x0 && c.c !== '='),
    );
    const numbered = /^\d+[.)]?$/.test(label);
    if (label) {
      finish();
      if (numbered) {
        exercise = label;
      }
    }

    const bars = signs.filter((s) => s.glyphs[0].startsWith('barline'));
    const clusters = buildLine(signs.filter((s) => !bars.includes(s)));
    if (label && !numbered) {
      for (const [index, cluster] of clusters.entries()) {
        group.push(...cluster.elements);
        finish(label + (clusters.length > 1 ? ' · ' + (index + 1) : ''));
      }
      continue;
    }

    // Match stacked fraction captions to the columns above them.
    const next = rows[rowIndex + 1];
    const columns = bars.filter(isDouble).map((s) => (s.x0 + s.x1) / 2);
    if (
      next?.math &&
      columns.length &&
      !next.signs.length &&
      !exercise &&
      !chars.some((c) => c.c === '=')
    ) {
      const captions = [...columns, Infinity].map((end, i) =>
        readText(
          next.chars.filter(
            (c) => c.x0 >= (columns[i - 1] ?? -Infinity) && c.x0 < end,
          ),
        ),
      );
      if (captions.every(Boolean)) {
        rowIndex++;
        rowCaptions = captions;
      }
    }
    if (dropCaps.length > 0 && buildDropCaps != null) {
      group.push(...buildDropCaps(dropCaps));
    }
    const items: (
      Cluster | { x: number; bar: Sign } | { x: number; equals: boolean }
    )[] = [
      ...clusters,
      ...bars.map((bar) => ({ x: (bar.x0 + bar.x1) / 2, bar })),
      ...chars
        .filter((c) => c.c === '=')
        .map((c) => ({ x: c.x0, equals: true })),
    ].sort((a, b) => a.x - b.x);
    for (const item of items) {
      if ('elements' in item) {
        group.push(...item.elements);
      } else if ('bar' in item) {
        const previous = group.at(-1);
        const glyph = item.bar.glyphs.find((g) => !g.endsWith('Above'));
        if (
          glyph &&
          (previous instanceof NoteElement ||
            previous instanceof MartyriaElement)
        ) {
          previous.measureBarRight = NeumeMappingService.getReverseMapping(
            glyph as SbmuflGlyphName,
          ) as MeasureBar;
        }
        if (isDouble(item.bar)) {
          finish();
        }
      } else {
        finish();
        equivalent = true;
      }
    }
    // Only a numbered exercise can have a continuation on the next row.
    if (!exercise) {
      finish();
    }
    rowCaptions = [];
  }
  finish();
  return result;
}

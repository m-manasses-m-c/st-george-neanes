import { toRaw } from 'vue';

import {
  ImageBoxElement,
  RichTextBoxElement,
  type ScoreElement,
  TextBoxElement,
} from '@/models/Element';
import type { Page } from '@/models/Page';
import { PageSetup } from '@/models/PageSetup';
import type { Score } from '@/models/Score';

import type { MeasuredTextBox } from './textBoxMeasurement';

const MARGIN = 10;
// Reflowed pages are trimmed to their content, so this only limits how much
// is rendered at once.
const PAGE_HEIGHT = 1400;
const MIN_PAGE_WIDTH = 240;

/**
 * A page setup that wraps the score to a phone screen. It is only used to lay
 * out the view. The score keeps its own page setup.
 */
export function createReflowPageSetup(
  score: Score,
  width: number,
  tallestBox: number,
) {
  // Images and boxes with a fixed width cannot wrap, so the page fits them.
  const widest = score.staff.elements.reduce((max, element) => {
    if (element instanceof ImageBoxElement) {
      return Math.max(max, element.imageWidth);
    }
    if (
      element instanceof TextBoxElement ||
      element instanceof RichTextBoxElement
    ) {
      return Math.max(max, element.customWidth ?? 0);
    }
    return max;
  }, 0);

  return Object.assign(new PageSetup(), score.pageSetup, {
    pageWidth: Math.max(width, widest + 2 * MARGIN, MIN_PAGE_WIDTH),
    pageHeight: Math.max(PAGE_HEIGHT, tallestBox + 200),
    topMargin: MARGIN,
    bottomMargin: MARGIN,
    leftMargin: MARGIN,
    rightMargin: MARGIN,
    facingPages: false,
    showHeader: false,
    showFooter: false,
  });
}

/** The same score, with its content shared, seen through another page setup. */
export function withPageSetup(score: Score, pageSetup: PageSetup): Score {
  return Object.create(score, {
    pageSetup: { value: pageSetup, enumerable: true },
  }) as Score;
}

/**
 * Text box heights measured at the phone's width. They are kept apart from
 * the elements so that saved scores and exports keep the page's heights.
 */
export class ReflowHeights {
  private readonly heights = new WeakMap<MeasuredTextBox, number>();

  get(element: MeasuredTextBox) {
    return this.heights.get(toRaw(element));
  }

  /** Returns whether the height changed. */
  set(element: MeasuredTextBox, height: number) {
    const raw = toRaw(element);
    if (this.heights.get(raw) === height) {
      return false;
    }
    this.heights.set(raw, height);
    return true;
  }

  /** Runs a layout with the phone heights, then puts the page heights back. */
  apply<T>(score: Score, layout: () => T): T {
    const restore: [MeasuredTextBox, number][] = [];
    for (const staff of toRaw(score).staves) {
      for (const element of staff.elements) {
        const raw = toRaw(element);
        if (
          raw instanceof TextBoxElement ||
          raw instanceof RichTextBoxElement
        ) {
          const height = this.heights.get(raw);
          if (height !== undefined) {
            restore.push([raw, raw.height]);
            raw.height = height;
          }
        }
      }
    }
    try {
      return layout();
    } finally {
      for (const [element, height] of restore) {
        element.height = height;
      }
    }
  }
}

function getBoxHeight(element: ScoreElement) {
  if (
    element instanceof TextBoxElement ||
    element instanceof RichTextBoxElement
  ) {
    return element.height;
  }
  return element instanceof ImageBoxElement ? element.imageHeight : 0;
}

/**
 * The bottom of a page's content, so a reflowed page has no blank rest. Call
 * it while the phone heights are applied.
 */
export function getContentBottom(page: Page, pageSetup: PageSetup) {
  const bottom = page.allLines
    .flatMap((line) => line.elements)
    .reduce(
      (max, element) =>
        Math.max(
          max,
          element.y + Math.max(getBoxHeight(element), pageSetup.lineHeight),
        ),
      0,
    );
  return Math.min(bottom + pageSetup.bottomMargin, pageSetup.pageHeight);
}

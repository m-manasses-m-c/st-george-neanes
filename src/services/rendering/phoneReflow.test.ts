import { describe, expect, it } from 'vitest';

import {
  ImageBoxElement,
  NoteElement,
  RichTextBoxElement,
} from '@/models/Element';
import { Line, Page } from '@/models/Page';
import { Score } from '@/models/Score';

import {
  createReflowPageSetup,
  getContentBottom,
  ReflowHeights,
  withPageSetup,
} from './phoneReflow';

describe('phone reflow', () => {
  it('fits the page to the screen without changing the score', () => {
    const score = new Score();
    const { pageWidth, leftMargin } = score.pageSetup;
    score.pageSetup.showHeader = true;
    const setup = createReflowPageSetup(score, 363, 0);
    const view = withPageSetup(score, setup);

    expect(view.pageSetup.pageWidth).toBe(363);
    expect(view.pageSetup.showHeader).toBe(false);
    expect(view.pageSetup.neumeDefaultFontSize).toBe(
      score.pageSetup.neumeDefaultFontSize,
    );
    expect(view.staff).toBe(score.staff);
    expect(view.staves[0]).toBe(score.staff);
    expect(view).toBeInstanceOf(Score);
    expect(score.pageSetup.pageWidth).toBe(pageWidth);
    expect(score.pageSetup.leftMargin).toBe(leftMargin);
    expect(score.pageSetup.showHeader).toBe(true);
  });

  it('widens the page for content that cannot wrap', () => {
    const score = new Score();
    const image = new ImageBoxElement();
    image.imageWidth = 500;
    score.staff.elements.push(image);
    expect(createReflowPageSetup(score, 363, 0).pageWidth).toBe(520);
  });

  it('makes room for the tallest text box', () => {
    expect(
      createReflowPageSetup(new Score(), 363, 3000).pageHeight,
    ).toBeGreaterThan(3000);
  });

  it('lays out with phone heights and keeps the page heights', () => {
    const score = new Score();
    const box = new RichTextBoxElement();
    box.height = 40;
    score.staff.elements.push(box);
    const heights = new ReflowHeights();

    expect(heights.set(box, 130)).toBe(true);
    expect(heights.set(box, 130)).toBe(false);
    expect(heights.apply(score, () => box.height)).toBe(130);
    expect(box.height).toBe(40);
    expect(() =>
      heights.apply(score, () => {
        throw new Error('layout failed');
      }),
    ).toThrow('layout failed');
    expect(box.height).toBe(40);
  });

  it('trims a page to its content', () => {
    const score = new Score();
    const setup = createReflowPageSetup(score, 363, 0);
    const page = new Page();
    const line = new Line();
    const note = new NoteElement();
    note.y = 100;
    line.elements.push(note);
    page.lines = [line];
    expect(getContentBottom(page, setup)).toBe(
      100 + setup.lineHeight + setup.bottomMargin,
    );
  });
});

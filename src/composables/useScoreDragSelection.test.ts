import { describe, expect, it } from 'vitest';

import { ElementType } from '@/models/Element';

import {
  canPasteIntoScoreSelection,
  clampDragRect,
  computeAutoScrollVelocity,
  createDragSelectionSession,
  finalizeDragSelection,
  hasCrossedDragThreshold,
  isPointInsideClientArea,
  isScoreDragAnchorElementType,
  normalizeDragRect,
  normalizeSelectionRange,
  planRangePasteOperation,
  resolveElementDragTargetIndex,
  resolveMarqueeSelection,
  type ScoreElementHitBox,
  stepDragSelectionSession,
  toMarqueeBox,
} from './useScoreDragSelection';

function makeHitBox(
  index: number,
  left: number,
  top: number,
  options: {
    width?: number;
    height?: number;
    pageIndex?: number;
    lineIndex?: number;
    staffId?: string;
    isEmpty?: boolean;
  } = {},
): ScoreElementHitBox {
  const width = options.width ?? 30;
  const height = options.height ?? 40;
  return {
    index,
    staffId: options.staffId ?? '',
    pageIndex: options.pageIndex ?? 0,
    lineIndex: options.lineIndex ?? 0,
    isEmpty: options.isEmpty ?? false,
    rect: {
      left,
      top,
      right: left + width,
      bottom: top + height,
    },
  };
}

function makeLtrTwoPageScore(): ScoreElementHitBox[] {
  return [
    // Page 0, line 0 (indices 0..2)
    makeHitBox(0, 100, 100, { pageIndex: 0, lineIndex: 0 }),
    makeHitBox(1, 150, 100, { pageIndex: 0, lineIndex: 0 }),
    makeHitBox(2, 200, 100, { pageIndex: 0, lineIndex: 0 }),
    // Page 0, line 1 (indices 3..5)
    makeHitBox(3, 100, 200, { pageIndex: 0, lineIndex: 1 }),
    makeHitBox(4, 150, 200, { pageIndex: 0, lineIndex: 1 }),
    makeHitBox(5, 200, 200, { pageIndex: 0, lineIndex: 1 }),
    // Page 1, line 0 (indices 6..8, plus trailing EmptyElement at index 9)
    makeHitBox(6, 100, 500, { pageIndex: 1, lineIndex: 0 }),
    makeHitBox(7, 150, 500, { pageIndex: 1, lineIndex: 0 }),
    makeHitBox(8, 200, 500, { pageIndex: 1, lineIndex: 0 }),
    makeHitBox(9, 250, 500, { pageIndex: 1, lineIndex: 0, isEmpty: true }),
  ];
}

function makeRtlTwoLineScore(): ScoreElementHitBox[] {
  return [
    // Line 0 runs right-to-left: index 0 is rightmost, index 2 is leftmost.
    makeHitBox(0, 300, 100, { pageIndex: 0, lineIndex: 0 }),
    makeHitBox(1, 250, 100, { pageIndex: 0, lineIndex: 0 }),
    makeHitBox(2, 200, 100, { pageIndex: 0, lineIndex: 0 }),
    // Line 1 runs right-to-left: index 3 is rightmost, index 5 is leftmost.
    makeHitBox(3, 300, 200, { pageIndex: 0, lineIndex: 1 }),
    makeHitBox(4, 250, 200, { pageIndex: 0, lineIndex: 1 }),
    makeHitBox(5, 200, 200, { pageIndex: 0, lineIndex: 1 }),
    makeHitBox(6, 150, 200, { pageIndex: 0, lineIndex: 1, isEmpty: true }),
  ];
}

describe('useScoreDragSelection pure geometry and state machine', () => {
  it('distinguishes click jitter from drag threshold', () => {
    const start = { x: 100, y: 100 };

    expect(hasCrossedDragThreshold(start, { x: 103, y: 103 })).toBe(false);
    expect(hasCrossedDragThreshold(start, { x: 105, y: 100 })).toBe(true);
    expect(hasCrossedDragThreshold(start, { x: 103, y: 104 })).toBe(true);
    expect(hasCrossedDragThreshold(start, { x: 102, y: 102 }, 8)).toBe(false);
  });

  it('identifies anchorable score element types', () => {
    expect(isScoreDragAnchorElementType(ElementType.Note)).toBe(true);
    expect(isScoreDragAnchorElementType(ElementType.Martyria)).toBe(true);
    expect(isScoreDragAnchorElementType(ElementType.Tempo)).toBe(true);
    expect(isScoreDragAnchorElementType(ElementType.ModeKey)).toBe(true);
    expect(isScoreDragAnchorElementType(ElementType.DropCap)).toBe(true);

    expect(isScoreDragAnchorElementType(ElementType.Empty)).toBe(false);
    expect(isScoreDragAnchorElementType(ElementType.TextBox)).toBe(false);
    expect(isScoreDragAnchorElementType(ElementType.RichTextBox)).toBe(false);
    expect(isScoreDragAnchorElementType(ElementType.ImageBox)).toBe(false);
  });

  it('enters drag mode immediately when pointer moves onto an adjacent element below threshold', () => {
    const hitBoxes = makeLtrTwoPageScore();
    const session = createDragSelectionSession({
      origin: 'element',
      staffId: '',
      anchorIndex: 0,
      anchorPoint: { x: 129, y: 120 },
      anchorContentPoint: { x: 129, y: 120 },
    });

    // Only 3px of motion, but hovered element already changed from 0 to 1.
    const moved = stepDragSelectionSession(session, {
      currentPoint: { x: 132, y: 120 },
      currentContentPoint: { x: 132, y: 120 },
      viewportAnchorPoint: { x: 129, y: 120 },
      hoveredElementIndex: 1,
      hoveredStaffId: '',
      hitBoxes,
      rtl: false,
    });

    expect(moved.enteredDrag).toBe(true);
    expect(moved.session.phase).toBe('dragging');
    expect(moved.range).toEqual({ start: 0, end: 1 });
  });

  it('keeps single-click jitter inside the same element in pending phase', () => {
    const hitBoxes = makeLtrTwoPageScore();
    const session = createDragSelectionSession({
      origin: 'element',
      staffId: '',
      anchorIndex: 1,
      anchorPoint: { x: 160, y: 120 },
      anchorContentPoint: { x: 160, y: 120 },
    });

    const jitter = stepDragSelectionSession(session, {
      currentPoint: { x: 162, y: 121 },
      currentContentPoint: { x: 162, y: 121 },
      viewportAnchorPoint: { x: 160, y: 120 },
      hoveredElementIndex: 1,
      hoveredStaffId: '',
      hitBoxes,
      rtl: false,
    });

    expect(jitter.enteredDrag).toBe(false);
    expect(jitter.session.phase).toBe('pending');
    expect(jitter.range).toBeNull();
    expect(finalizeDragSelection(jitter.session)).toEqual({ kind: 'none' });
  });

  it('resolves LTR forward and backward drags across elements, gaps, margins, lines, and pages', () => {
    const hitBoxes = makeLtrTwoPageScore();

    // Direct hits
    expect(
      resolveElementDragTargetIndex(hitBoxes, { x: 115, y: 120 }, '', false),
    ).toBe(0);
    expect(
      resolveElementDragTargetIndex(hitBoxes, { x: 215, y: 220 }, '', false),
    ).toBe(5);

    // Gap between index 0 (100..130) and index 1 (150..180): midpoint is 140
    expect(
      resolveElementDragTargetIndex(hitBoxes, { x: 135, y: 120 }, '', false),
    ).toBe(0);
    expect(
      resolveElementDragTargetIndex(hitBoxes, { x: 145, y: 120 }, '', false),
    ).toBe(1);

    // Left and right margins clamp to line start and line end
    expect(
      resolveElementDragTargetIndex(hitBoxes, { x: 20, y: 220 }, '', false),
    ).toBe(3);
    expect(
      resolveElementDragTargetIndex(hitBoxes, { x: 400, y: 120 }, '', false),
    ).toBe(2);

    // Trailing EmptyElement (index 9 at 250..280 on page 1) is excluded,
    // so dragging past index 8 clamps to the last non-empty element (8).
    expect(
      resolveElementDragTargetIndex(hitBoxes, { x: 265, y: 520 }, '', false),
    ).toBe(8);

    // Inter-page gutter (y=360 is closer to page 0 line 1 bottom 240 than page 1 top 500)
    expect(
      resolveElementDragTargetIndex(hitBoxes, { x: 165, y: 360 }, '', false),
    ).toBe(4);
    expect(
      resolveElementDragTargetIndex(hitBoxes, { x: 165, y: 400 }, '', false),
    ).toBe(7);

    // Above first line and below last line
    expect(
      resolveElementDragTargetIndex(hitBoxes, { x: 165, y: 10 }, '', false),
    ).toBe(1);
    expect(
      resolveElementDragTargetIndex(hitBoxes, { x: 115, y: 700 }, '', false),
    ).toBe(6);
  });

  it('tracks multi-page forward and backward element drag sessions cleanly', () => {
    const hitBoxes = makeLtrTwoPageScore();
    let session = createDragSelectionSession({
      origin: 'element',
      staffId: '',
      anchorIndex: 1,
      anchorPoint: { x: 165, y: 120 },
      anchorContentPoint: { x: 165, y: 120 },
    });

    // Forward across pages from index 1 to index 7
    const step1 = stepDragSelectionSession(session, {
      currentPoint: { x: 165, y: 520 },
      currentContentPoint: { x: 165, y: 520 },
      viewportAnchorPoint: { x: 165, y: 120 },
      hoveredElementIndex: 7,
      hoveredStaffId: '',
      hitBoxes,
      rtl: false,
    });
    session = step1.session;
    expect(step1.range).toEqual({ start: 1, end: 7 });

    // Reverse backward past anchor onto index 0
    const step2 = stepDragSelectionSession(session, {
      currentPoint: { x: 110, y: 120 },
      currentContentPoint: { x: 110, y: 120 },
      viewportAnchorPoint: { x: 165, y: 120 },
      hoveredElementIndex: 0,
      hoveredStaffId: '',
      hitBoxes,
      rtl: false,
    });
    session = step2.session;
    expect(step2.range).toEqual({ start: 1, end: 0 });
    expect(finalizeDragSelection(session)).toEqual({
      kind: 'range',
      range: { start: 1, end: 0 },
      staffId: '',
    });

    // Drag back onto anchor element and release: collapses to single selection
    const step3 = stepDragSelectionSession(session, {
      currentPoint: { x: 165, y: 120 },
      currentContentPoint: { x: 165, y: 120 },
      viewportAnchorPoint: { x: 165, y: 120 },
      hoveredElementIndex: 1,
      hoveredStaffId: '',
      hitBoxes,
      rtl: false,
    });
    expect(finalizeDragSelection(step3.session)).toEqual({
      kind: 'single',
      index: 1,
      staffId: '',
    });
  });

  it('resolves Melkite RTL drags in right-to-left reading order', () => {
    const rtlBoxes = makeRtlTwoLineScore();

    // Right margin maps to start of RTL line (index 0 on line 0, index 3 on line 1)
    expect(
      resolveElementDragTargetIndex(rtlBoxes, { x: 420, y: 120 }, '', true),
    ).toBe(0);
    expect(
      resolveElementDragTargetIndex(rtlBoxes, { x: 420, y: 220 }, '', true),
    ).toBe(3);

    // Left margin maps to end of RTL line (index 2 on line 0, index 5 on line 1, skipping empty 6)
    expect(
      resolveElementDragTargetIndex(rtlBoxes, { x: 50, y: 120 }, '', true),
    ).toBe(2);
    expect(
      resolveElementDragTargetIndex(rtlBoxes, { x: 50, y: 220 }, '', true),
    ).toBe(5);

    // Gap between RTL index 0 (300..330) and index 1 (250..280): midpoint is 290
    expect(
      resolveElementDragTargetIndex(rtlBoxes, { x: 295, y: 120 }, '', true),
    ).toBe(0);
    expect(
      resolveElementDragTargetIndex(rtlBoxes, { x: 285, y: 120 }, '', true),
    ).toBe(1);

    // Forward RTL drag from index 1 leftward and down to index 4
    const session = createDragSelectionSession({
      origin: 'element',
      staffId: '',
      anchorIndex: 1,
      anchorPoint: { x: 265, y: 120 },
      anchorContentPoint: { x: 265, y: 120 },
    });
    const moved = stepDragSelectionSession(session, {
      currentPoint: { x: 265, y: 220 },
      currentContentPoint: { x: 265, y: 220 },
      viewportAnchorPoint: { x: 265, y: 120 },
      hoveredElementIndex: null,
      hoveredStaffId: null,
      hitBoxes: rtlBoxes,
      rtl: true,
    });
    expect(moved.range).toEqual({ start: 1, end: 4 });
  });

  it('keeps main staff and footnote staves strictly isolated during drag', () => {
    const hitBoxes = [
      ...makeLtrTwoPageScore(),
      makeHitBox(0, 100, 620, { pageIndex: 1, lineIndex: 2, staffId: 'fn-1' }),
      makeHitBox(1, 150, 620, { pageIndex: 1, lineIndex: 2, staffId: 'fn-1' }),
      makeHitBox(2, 200, 620, {
        pageIndex: 1,
        lineIndex: 2,
        staffId: 'fn-1',
        isEmpty: true,
      }),
    ];

    // Dragging on main staff down over footnote body stays in main staff (ends at index 8).
    const mainSession = createDragSelectionSession({
      origin: 'element',
      staffId: '',
      anchorIndex: 6,
      anchorPoint: { x: 115, y: 520 },
      anchorContentPoint: { x: 115, y: 520 },
    });
    const movedOverFootnote = stepDragSelectionSession(mainSession, {
      currentPoint: { x: 165, y: 635 },
      currentContentPoint: { x: 165, y: 635 },
      viewportAnchorPoint: { x: 115, y: 520 },
      hoveredElementIndex: 1,
      hoveredStaffId: 'fn-1',
      hitBoxes,
      rtl: false,
    });
    expect(movedOverFootnote.staffId).toBe('');
    expect(movedOverFootnote.range).toEqual({ start: 6, end: 7 });

    // Dragging inside footnote fn-1 stays inside fn-1.
    const fnSession = createDragSelectionSession({
      origin: 'element',
      staffId: 'fn-1',
      anchorIndex: 0,
      anchorPoint: { x: 115, y: 635 },
      anchorContentPoint: { x: 115, y: 635 },
    });
    const movedFn = stepDragSelectionSession(fnSession, {
      currentPoint: { x: 165, y: 635 },
      currentContentPoint: { x: 165, y: 635 },
      viewportAnchorPoint: { x: 115, y: 635 },
      hoveredElementIndex: 1,
      hoveredStaffId: 'fn-1',
      hitBoxes,
      rtl: false,
    });
    expect(movedFn.staffId).toBe('fn-1');
    expect(movedFn.range).toEqual({ start: 0, end: 1 });
  });

  it('resolves whitespace marquee selection for LTR, RTL, backward, and offscreen anchor cases', () => {
    const ltrBoxes = makeLtrTwoPageScore();

    // Forward LTR marquee over indices 1..2 on line 0
    const forwardHit = resolveMarqueeSelection(
      ltrBoxes,
      normalizeDragRect({ x: 140, y: 90 }, { x: 240, y: 150 }),
      { x: 140, y: 90 },
      { x: 240, y: 150 },
      false,
    );
    expect(forwardHit).toEqual({
      staffId: '',
      range: { start: 1, end: 2 },
      anchorIndex: 1,
    });

    // Backward LTR marquee over indices 2..0 on line 0
    const backwardHit = resolveMarqueeSelection(
      ltrBoxes,
      normalizeDragRect({ x: 240, y: 150 }, { x: 90, y: 90 }),
      { x: 240, y: 150 },
      { x: 90, y: 90 },
      false,
    );
    expect(backwardHit).toEqual({
      staffId: '',
      range: { start: 2, end: 0 },
      anchorIndex: 2,
    });

    // RTL forward marquee (right to left) over indices 0..2
    const rtlBoxes = makeRtlTwoLineScore();
    const rtlForward = resolveMarqueeSelection(
      rtlBoxes,
      normalizeDragRect({ x: 340, y: 90 }, { x: 190, y: 150 }),
      { x: 340, y: 90 },
      { x: 190, y: 150 },
      true,
    );
    expect(rtlForward).toEqual({
      staffId: '',
      range: { start: 0, end: 2 },
      anchorIndex: 0,
    });

    // RTL backward marquee (left to right) over indices 2..0
    const rtlBackward = resolveMarqueeSelection(
      rtlBoxes,
      normalizeDragRect({ x: 190, y: 90 }, { x: 340, y: 150 }),
      { x: 190, y: 90 },
      { x: 340, y: 150 },
      true,
    );
    expect(rtlBackward).toEqual({
      staffId: '',
      range: { start: 2, end: 0 },
      anchorIndex: 2,
    });

    // Cross-page virtualization: page 0 scrolled offscreen, only page 1 boxes visible,
    // sticky anchor index 1 preserves the full span 1..7.
    const page1Only = ltrBoxes.filter((box) => box.pageIndex === 1);
    const crossPage = resolveMarqueeSelection(
      page1Only,
      normalizeDragRect({ x: 90, y: -200 }, { x: 190, y: 550 }),
      { x: 90, y: -200 },
      { x: 190, y: 550 },
      false,
      '',
      1,
    );
    expect(crossPage).toEqual({
      staffId: '',
      range: { start: 1, end: 7 },
      anchorIndex: 1,
    });

    // Marquee in empty margin hits nothing
    const emptyHit = resolveMarqueeSelection(
      ltrBoxes,
      normalizeDragRect({ x: 10, y: 10 }, { x: 60, y: 60 }),
      { x: 10, y: 10 },
      { x: 60, y: 60 },
      false,
    );
    expect(emptyHit).toBeNull();
  });

  it('shrinks and clears whitespace marquee selection when dragged back off elements', () => {
    const hitBoxes = makeLtrTwoPageScore();
    let session = createDragSelectionSession({
      origin: 'whitespace',
      staffId: null,
      anchorIndex: null,
      anchorPoint: { x: 80, y: 90 },
      anchorContentPoint: { x: 80, y: 90 },
    });

    // Expand over indices 0..2
    const expand = stepDragSelectionSession(session, {
      currentPoint: { x: 240, y: 150 },
      currentContentPoint: { x: 240, y: 150 },
      viewportAnchorPoint: { x: 80, y: 90 },
      hoveredElementIndex: null,
      hoveredStaffId: null,
      hitBoxes,
      rtl: false,
    });
    session = expand.session;
    expect(expand.range).toEqual({ start: 0, end: 2 });

    // Shrink back to cover only index 0
    const shrink = stepDragSelectionSession(session, {
      currentPoint: { x: 115, y: 120 },
      currentContentPoint: { x: 115, y: 120 },
      viewportAnchorPoint: { x: 80, y: 90 },
      hoveredElementIndex: null,
      hoveredStaffId: null,
      hitBoxes,
      rtl: false,
    });
    session = shrink.session;
    expect(shrink.range).toEqual({ start: 0, end: 0 });
    expect(finalizeDragSelection(session)).toEqual({
      kind: 'single',
      index: 0,
      staffId: '',
    });

    // Shrink completely into margin
    const cleared = stepDragSelectionSession(session, {
      currentPoint: { x: 90, y: 95 },
      currentContentPoint: { x: 90, y: 95 },
      viewportAnchorPoint: { x: 80, y: 90 },
      hoveredElementIndex: null,
      hoveredStaffId: null,
      hitBoxes,
      rtl: false,
    });
    expect(cleared.range).toBeNull();
    expect(finalizeDragSelection(cleared.session)).toEqual({ kind: 'none' });
  });

  it('computes marquee clamping, client-area scrollbar checks, and edge auto-scroll velocities', () => {
    const bounds = { left: 100, top: 50, right: 500, bottom: 450 };

    expect(isPointInsideClientArea({ x: 505, y: 200 }, bounds)).toBe(false);
    expect(isPointInsideClientArea({ x: 250, y: 200 }, bounds)).toBe(true);

    const clamped = clampDragRect(
      { left: 80, top: 20, right: 300, bottom: 500 },
      bounds,
    );
    expect(clamped).toEqual({ left: 100, top: 50, right: 300, bottom: 450 });
    expect(toMarqueeBox(clamped!)).toEqual({
      left: 100,
      top: 50,
      width: 200,
      height: 400,
    });
    expect(
      clampDragRect({ left: 0, top: 0, right: 50, bottom: 40 }, bounds),
    ).toBeNull();

    // Auto-scroll velocity: dead zone in middle, negative near start, positive near end
    expect(computeAutoScrollVelocity(250, 50, 450, 40, 20)).toBe(0);
    expect(computeAutoScrollVelocity(70, 50, 450, 40, 20)).toBe(-10);
    expect(computeAutoScrollVelocity(30, 50, 450, 40, 20)).toBe(-20);
    expect(computeAutoScrollVelocity(430, 50, 450, 40, 20)).toBe(10);
    expect(computeAutoScrollVelocity(470, 50, 450, 40, 20)).toBe(20);
  });
});

describe('clipboard selection and range-paste helpers', () => {
  it('normalizes and clamps selection ranges safely', () => {
    expect(normalizeSelectionRange(null, 5)).toBeNull();
    expect(normalizeSelectionRange({ start: 0, end: 1 }, 0)).toBeNull();
    expect(normalizeSelectionRange({ start: 4, end: 1 }, 6)).toEqual({
      start: 1,
      end: 4,
    });
    expect(normalizeSelectionRange({ start: -3, end: 99 }, 5)).toEqual({
      start: 0,
      end: 4,
    });
  });

  it('enables paste for both single-element and multi-element range selections', () => {
    expect(
      canPasteIntoScoreSelection({
        clipboardLength: 2,
        selectedElementIndex: 0,
        selectionRange: null,
      }),
    ).toBe(true);
    expect(
      canPasteIntoScoreSelection({
        clipboardLength: 2,
        selectedElementIndex: -1,
        selectionRange: { start: 1, end: 3 },
      }),
    ).toBe(true);
    expect(
      canPasteIntoScoreSelection({
        clipboardLength: 0,
        selectedElementIndex: 0,
        selectionRange: { start: 0, end: 2 },
      }),
    ).toBe(false);
    expect(
      canPasteIntoScoreSelection({
        clipboardLength: 2,
        selectedElementIndex: -1,
        selectionRange: null,
      }),
    ).toBe(false);
  });

  it('plans atomic range replacement pastes for forward, backward, select-all, and empty-tail ranges', () => {
    const staff = [
      { elementType: ElementType.Note },
      { elementType: ElementType.Note },
      { elementType: ElementType.Martyria },
      { elementType: ElementType.Note },
      { elementType: ElementType.Empty },
    ];

    // Replace middle range 1..2 with 3 pasted elements -> [0, P0, P1, P2, 3, Empty]
    expect(
      planRangePasteOperation({
        elements: staff,
        selectionRange: { start: 1, end: 2 },
        clipboardLength: 3,
      }),
    ).toEqual({
      normalizedRange: { start: 1, end: 2 },
      removalIndices: [1, 2],
      insertAtIndex: 1,
      finalSelectedIndex: 3,
    });

    // Backward drag range 3..1 replaced by 1 pasted element -> [0, P0, Empty]
    expect(
      planRangePasteOperation({
        elements: staff,
        selectionRange: { start: 3, end: 1 },
        clipboardLength: 1,
      }),
    ).toEqual({
      normalizedRange: { start: 1, end: 3 },
      removalIndices: [1, 2, 3],
      insertAtIndex: 1,
      finalSelectedIndex: 1,
    });

    // Select-all range 0..3 replaced by 2 pasted elements -> [P0, P1, Empty]
    expect(
      planRangePasteOperation({
        elements: staff,
        selectionRange: { start: 0, end: 3 },
        clipboardLength: 2,
      }),
    ).toEqual({
      normalizedRange: { start: 0, end: 3 },
      removalIndices: [0, 1, 2, 3],
      insertAtIndex: 0,
      finalSelectedIndex: 1,
    });

    // Range overlapping trailing EmptyElement never removes or inserts past EmptyElement
    expect(
      planRangePasteOperation({
        elements: staff,
        selectionRange: { start: 2, end: 4 },
        clipboardLength: 2,
      }),
    ).toEqual({
      normalizedRange: { start: 2, end: 4 },
      removalIndices: [2, 3],
      insertAtIndex: 2,
      finalSelectedIndex: 3,
    });

    // Range covering only trailing EmptyElement inserts before EmptyElement
    expect(
      planRangePasteOperation({
        elements: staff,
        selectionRange: { start: 4, end: 4 },
        clipboardLength: 2,
      }),
    ).toEqual({
      normalizedRange: { start: 4, end: 4 },
      removalIndices: [],
      insertAtIndex: 4,
      finalSelectedIndex: 5,
    });

    // Empty clipboard returns null
    expect(
      planRangePasteOperation({
        elements: staff,
        selectionRange: { start: 1, end: 2 },
        clipboardLength: 0,
      }),
    ).toBeNull();
  });
});

import type { CSSProperties, Ref } from 'vue';
import { computed, onBeforeUnmount, ref } from 'vue';

import { ElementType, type ScoreElement } from '@/models/Element';
import type { ScoreElementSelectionRange } from '@/models/ScoreElementSelectionRange';

export const SCORE_DRAG_THRESHOLD_PX = 5;
export const SCORE_DRAG_AUTO_SCROLL_EDGE_PX = 36;
export const SCORE_DRAG_AUTO_SCROLL_MAX_SPEED_PX = 18;

export interface DragPoint {
  x: number;
  y: number;
}

export interface DragRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface SelectionMarqueeBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ScoreElementHitBox {
  index: number;
  staffId: string;
  pageIndex: number;
  lineIndex: number;
  isEmpty: boolean;
  rect: DragRect;
}

export type DragSelectionOrigin = 'element' | 'whitespace';

export interface DragSelectionSession {
  phase: 'pending' | 'dragging';
  origin: DragSelectionOrigin;
  lockedStaffId: string | null;
  staffId: string | null;
  anchorIndex: number | null;
  anchorPoint: DragPoint;
  currentPoint: DragPoint;
  anchorContentPoint: DragPoint;
  currentContentPoint: DragPoint;
  activeRange: ScoreElementSelectionRange | null;
  lastKnownTargetIndex: number | null;
  modifiedSelection: boolean;
}

export interface DragSelectionStepInput {
  currentPoint: DragPoint;
  currentContentPoint: DragPoint;
  viewportAnchorPoint: DragPoint;
  hoveredElementIndex: number | null;
  hoveredStaffId: string | null;
  hoveredElementIsEmpty?: boolean;
  hitBoxes: readonly ScoreElementHitBox[];
  rtl: boolean;
  anchorIsOffscreen?: boolean;
  thresholdPx?: number;
}

export interface DragSelectionUpdateResult {
  session: DragSelectionSession;
  enteredDrag: boolean;
  range: ScoreElementSelectionRange | null;
  staffId: string | null;
}

export type DragSelectionCommitResult =
  | { kind: 'none' }
  | { kind: 'single'; index: number; staffId: string }
  | { kind: 'range'; range: ScoreElementSelectionRange; staffId: string };

export interface RangePastePlan {
  normalizedRange: ScoreElementSelectionRange;
  removalIndices: number[];
  insertAtIndex: number;
  finalSelectedIndex: number;
}

const DRAG_ANCHOR_ELEMENT_TYPES = new Set<string>([
  ElementType.Note,
  ElementType.Martyria,
  ElementType.Tempo,
  ElementType.ModeKey,
  ElementType.DropCap,
]);

export function isScoreDragAnchorElementType(elementType: string): boolean {
  return DRAG_ANCHOR_ELEMENT_TYPES.has(elementType);
}

const HOVER_SUBELEMENT_FALLBACK_SELECTOR =
  '.lyrics-container, .annotation-container, .alternate-line-container';

const SCORE_DRAG_IGNORED_SELECTOR = [
  'input',
  'textarea',
  'select',
  'button',
  'a',
  '[contenteditable="true"]',
  '[contenteditable="plaintext-only"]',
  '.lyrics-container',
  '.text-box-container',
  '.rich-text-box-container',
  '.annotation-container',
  '.alternate-line-container',
  '.footnote-label',
  '.footnote-overflow',
  '.vdr',
  '.handle',
].join(', ');

const PRIMARY_NEUME_BOX_SELECTOR =
  ':scope > .neume-box > .syllable-box, :scope > .neume-box > .marytria-neume-box, :scope > .neume-box > .tempo-neume-box';

export function hasCrossedDragThreshold(
  start: DragPoint,
  current: DragPoint,
  thresholdPx: number = SCORE_DRAG_THRESHOLD_PX,
): boolean {
  return Math.hypot(current.x - start.x, current.y - start.y) >= thresholdPx;
}

export function normalizeDragRect(start: DragPoint, end: DragPoint): DragRect {
  return {
    left: Math.min(start.x, end.x),
    top: Math.min(start.y, end.y),
    right: Math.max(start.x, end.x),
    bottom: Math.max(start.y, end.y),
  };
}

export function clampDragRect(
  rect: DragRect,
  bounds: DragRect,
): DragRect | null {
  const left = Math.max(rect.left, bounds.left);
  const top = Math.max(rect.top, bounds.top);
  const right = Math.min(rect.right, bounds.right);
  const bottom = Math.min(rect.bottom, bounds.bottom);

  if (right <= left || bottom <= top) {
    return null;
  }

  return { left, top, right, bottom };
}

export function toMarqueeBox(rect: DragRect): SelectionMarqueeBox {
  return {
    left: rect.left,
    top: rect.top,
    width: rect.right - rect.left,
    height: rect.bottom - rect.top,
  };
}

export function rectsIntersect(a: DragRect, b: DragRect): boolean {
  return (
    a.left <= b.right &&
    a.right >= b.left &&
    a.top <= b.bottom &&
    a.bottom >= b.top
  );
}

export function pointInRect(point: DragPoint, rect: DragRect): boolean {
  return (
    point.x >= rect.left &&
    point.x <= rect.right &&
    point.y >= rect.top &&
    point.y <= rect.bottom
  );
}

export function isPointInsideClientArea(
  point: DragPoint,
  clientArea: DragRect,
): boolean {
  return (
    point.x >= clientArea.left &&
    point.x <= clientArea.right &&
    point.y >= clientArea.top &&
    point.y <= clientArea.bottom
  );
}

function distanceToInterval(value: number, start: number, end: number): number {
  if (value < start) {
    return start - value;
  }
  if (value > end) {
    return value - end;
  }
  return 0;
}

export function getSelectableHitBoxes(
  hitBoxes: readonly ScoreElementHitBox[],
  staffId: string,
): ScoreElementHitBox[] {
  return hitBoxes
    .filter((box) => box.staffId === staffId && !box.isEmpty)
    .sort((a, b) => a.index - b.index);
}

export function resolveElementDragTargetIndex(
  hitBoxes: readonly ScoreElementHitBox[],
  pointer: DragPoint,
  staffId: string,
  rtl: boolean,
): number | null {
  const candidates = getSelectableHitBoxes(hitBoxes, staffId);

  if (candidates.length === 0) {
    return null;
  }

  // Prefer a direct bounding-box hit before falling back to nearest-line lookup.
  let directHit: ScoreElementHitBox | null = null;
  let directHitDistance = Infinity;

  for (const box of candidates) {
    if (!pointInRect(pointer, box.rect)) {
      continue;
    }

    const centerX = (box.rect.left + box.rect.right) / 2;
    const centerY = (box.rect.top + box.rect.bottom) / 2;
    const distance = Math.hypot(pointer.x - centerX, pointer.y - centerY);

    if (
      directHit === null ||
      distance < directHitDistance ||
      (distance === directHitDistance && box.index < directHit.index)
    ) {
      directHit = box;
      directHitDistance = distance;
    }
  }

  if (directHit !== null) {
    return directHit.index;
  }

  // Group rendered elements by visual line (pageIndex + lineIndex) so dragging
  // across margins, inter-neume gaps, or inter-page gutters tracks cleanly.
  const linesByKey = new Map<
    string,
    {
      pageIndex: number;
      lineIndex: number;
      top: number;
      bottom: number;
      boxes: ScoreElementHitBox[];
    }
  >();

  for (const box of candidates) {
    const key = `${box.pageIndex}:${box.lineIndex}`;
    const existing = linesByKey.get(key);

    if (existing == null) {
      linesByKey.set(key, {
        pageIndex: box.pageIndex,
        lineIndex: box.lineIndex,
        top: box.rect.top,
        bottom: box.rect.bottom,
        boxes: [box],
      });
    } else {
      existing.top = Math.min(existing.top, box.rect.top);
      existing.bottom = Math.max(existing.bottom, box.rect.bottom);
      existing.boxes.push(box);
    }
  }

  const lines = [...linesByKey.values()];
  let bestLine = lines[0];
  let bestVerticalDistance = distanceToInterval(
    pointer.y,
    bestLine.top,
    bestLine.bottom,
  );
  let bestCenterDistance = Math.abs(
    pointer.y - (bestLine.top + bestLine.bottom) / 2,
  );

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    const verticalDistance = distanceToInterval(
      pointer.y,
      line.top,
      line.bottom,
    );
    const centerY = (line.top + line.bottom) / 2;
    const centerDistance = Math.abs(pointer.y - centerY);

    if (
      verticalDistance < bestVerticalDistance ||
      (verticalDistance === bestVerticalDistance &&
        centerDistance < bestCenterDistance) ||
      (verticalDistance === bestVerticalDistance &&
        centerDistance === bestCenterDistance &&
        (line.pageIndex < bestLine.pageIndex ||
          (line.pageIndex === bestLine.pageIndex &&
            line.lineIndex < bestLine.lineIndex)))
    ) {
      bestLine = line;
      bestVerticalDistance = verticalDistance;
      bestCenterDistance = centerDistance;
    }
  }

  const lineBoxes = bestLine.boxes;
  const firstBox = lineBoxes[0];
  const lastBox = lineBoxes[lineBoxes.length - 1];

  if (!rtl) {
    if (pointer.x <= firstBox.rect.left) {
      return firstBox.index;
    }
    if (pointer.x >= lastBox.rect.right) {
      return lastBox.index;
    }
  } else {
    if (pointer.x >= firstBox.rect.right) {
      return firstBox.index;
    }
    if (pointer.x <= lastBox.rect.left) {
      return lastBox.index;
    }
  }

  let bestBox = firstBox;
  let bestHorizontalDistance = Infinity;
  let bestCenterXDistance = Infinity;

  for (const box of lineBoxes) {
    const horizontalDistance = distanceToInterval(
      pointer.x,
      box.rect.left,
      box.rect.right,
    );
    const centerX = (box.rect.left + box.rect.right) / 2;
    const centerXDistance = Math.abs(pointer.x - centerX);

    if (
      horizontalDistance < bestHorizontalDistance ||
      (horizontalDistance === bestHorizontalDistance &&
        centerXDistance < bestCenterXDistance) ||
      (horizontalDistance === bestHorizontalDistance &&
        centerXDistance === bestCenterXDistance &&
        box.index < bestBox.index)
    ) {
      bestBox = box;
      bestHorizontalDistance = horizontalDistance;
      bestCenterXDistance = centerXDistance;
    }
  }

  return bestBox.index;
}

export function resolveMarqueeSelection(
  hitBoxes: readonly ScoreElementHitBox[],
  marqueeRect: DragRect,
  startPoint: DragPoint,
  currentPoint: DragPoint,
  rtl: boolean,
  preferredStaffId: string | null = null,
  stickyAnchorIndex: number | null = null,
): {
  staffId: string;
  range: ScoreElementSelectionRange;
  anchorIndex: number;
} | null {
  const intersected = hitBoxes.filter(
    (box) => !box.isEmpty && rectsIntersect(marqueeRect, box.rect),
  );

  if (intersected.length === 0) {
    return null;
  }

  let targetStaffId = preferredStaffId;

  if (targetStaffId === null) {
    const hasMainStaffHit = intersected.some((box) => box.staffId === '');
    if (hasMainStaffHit) {
      targetStaffId = '';
    } else {
      let closest = intersected[0];
      let closestDistance = Infinity;

      for (const box of intersected) {
        const centerX = (box.rect.left + box.rect.right) / 2;
        const centerY = (box.rect.top + box.rect.bottom) / 2;
        const distance = Math.hypot(
          startPoint.x - centerX,
          startPoint.y - centerY,
        );

        if (distance < closestDistance) {
          closest = box;
          closestDistance = distance;
        }
      }

      targetStaffId = closest.staffId;
    }
  }

  const staffHits = intersected
    .filter((box) => box.staffId === targetStaffId)
    .sort((a, b) => a.index - b.index);

  if (staffHits.length === 0) {
    return null;
  }

  const minHit = staffHits[0];
  const maxHit = staffHits[staffHits.length - 1];
  const combinedMin =
    stickyAnchorIndex === null
      ? minHit.index
      : Math.min(stickyAnchorIndex, minHit.index);
  const combinedMax =
    stickyAnchorIndex === null
      ? maxHit.index
      : Math.max(stickyAnchorIndex, maxHit.index);

  const sameVisualLine =
    minHit.pageIndex === maxHit.pageIndex &&
    minHit.lineIndex === maxHit.lineIndex &&
    stickyAnchorIndex === null;

  const isBackward = sameVisualLine
    ? rtl
      ? currentPoint.x > startPoint.x
      : currentPoint.x < startPoint.x
    : currentPoint.y < startPoint.y;

  if (isBackward) {
    return {
      staffId: targetStaffId,
      range: { start: combinedMax, end: combinedMin },
      anchorIndex: stickyAnchorIndex ?? combinedMax,
    };
  }

  return {
    staffId: targetStaffId,
    range: { start: combinedMin, end: combinedMax },
    anchorIndex: stickyAnchorIndex ?? combinedMin,
  };
}

export function createDragSelectionSession(args: {
  origin: DragSelectionOrigin;
  staffId: string | null;
  anchorIndex: number | null;
  anchorPoint: DragPoint;
  anchorContentPoint: DragPoint;
}): DragSelectionSession {
  return {
    phase: 'pending',
    origin: args.origin,
    lockedStaffId: args.staffId,
    staffId: args.staffId,
    anchorIndex: args.anchorIndex,
    anchorPoint: { ...args.anchorPoint },
    currentPoint: { ...args.anchorPoint },
    anchorContentPoint: { ...args.anchorContentPoint },
    currentContentPoint: { ...args.anchorContentPoint },
    activeRange: null,
    lastKnownTargetIndex: args.anchorIndex,
    modifiedSelection: false,
  };
}

export function stepDragSelectionSession(
  session: DragSelectionSession,
  input: DragSelectionStepInput,
): DragSelectionUpdateResult {
  const thresholdPx = input.thresholdPx ?? SCORE_DRAG_THRESHOLD_PX;
  const hoveredNonEmptySameStaff =
    input.hoveredElementIndex !== null &&
    !input.hoveredElementIsEmpty &&
    input.hoveredStaffId === session.staffId;

  const movedToDifferentElement =
    session.origin === 'element' &&
    hoveredNonEmptySameStaff &&
    input.hoveredElementIndex !== session.anchorIndex;

  let phase = session.phase;
  let enteredDrag = false;

  if (phase === 'pending') {
    if (
      movedToDifferentElement ||
      hasCrossedDragThreshold(
        session.anchorPoint,
        input.currentPoint,
        thresholdPx,
      )
    ) {
      phase = 'dragging';
      enteredDrag = true;
    } else {
      return {
        session: {
          ...session,
          currentPoint: { ...input.currentPoint },
          currentContentPoint: { ...input.currentContentPoint },
        },
        enteredDrag: false,
        range: null,
        staffId: session.staffId,
      };
    }
  }

  if (session.origin === 'element') {
    const staffId = session.staffId!;
    const anchorIndex = session.anchorIndex!;

    const targetIndex =
      hoveredNonEmptySameStaff && input.hoveredElementIndex !== null
        ? input.hoveredElementIndex
        : (resolveElementDragTargetIndex(
            input.hitBoxes,
            input.currentPoint,
            staffId,
            input.rtl,
          ) ??
          session.lastKnownTargetIndex ??
          anchorIndex);

    const range: ScoreElementSelectionRange = {
      start: anchorIndex,
      end: targetIndex,
    };

    return {
      session: {
        ...session,
        phase,
        currentPoint: { ...input.currentPoint },
        currentContentPoint: { ...input.currentContentPoint },
        activeRange: range,
        lastKnownTargetIndex: targetIndex,
        modifiedSelection: true,
      },
      enteredDrag,
      range,
      staffId,
    };
  }

  // Whitespace marquee drag
  const marqueeRect = normalizeDragRect(
    input.viewportAnchorPoint,
    input.currentPoint,
  );
  const marqueeHit = resolveMarqueeSelection(
    input.hitBoxes,
    marqueeRect,
    input.viewportAnchorPoint,
    input.currentPoint,
    input.rtl,
    session.lockedStaffId,
    input.anchorIsOffscreen ? session.anchorIndex : null,
  );

  if (marqueeHit === null) {
    return {
      session: {
        ...session,
        phase,
        staffId: session.lockedStaffId,
        currentPoint: { ...input.currentPoint },
        currentContentPoint: { ...input.currentContentPoint },
        activeRange: null,
      },
      enteredDrag,
      range: null,
      staffId: session.lockedStaffId,
    };
  }

  const nextAnchorIndex =
    input.anchorIsOffscreen && session.staffId === marqueeHit.staffId
      ? (session.anchorIndex ?? marqueeHit.anchorIndex)
      : marqueeHit.anchorIndex;

  return {
    session: {
      ...session,
      phase,
      staffId: marqueeHit.staffId,
      anchorIndex: nextAnchorIndex,
      currentPoint: { ...input.currentPoint },
      currentContentPoint: { ...input.currentContentPoint },
      activeRange: marqueeHit.range,
      lastKnownTargetIndex: marqueeHit.range.end,
      modifiedSelection: true,
    },
    enteredDrag,
    range: marqueeHit.range,
    staffId: marqueeHit.staffId,
  };
}

export function finalizeDragSelection(
  session: DragSelectionSession,
): DragSelectionCommitResult {
  if (
    session.phase !== 'dragging' ||
    session.activeRange === null ||
    session.staffId === null
  ) {
    return { kind: 'none' };
  }

  if (session.activeRange.start === session.activeRange.end) {
    return {
      kind: 'single',
      index: session.activeRange.start,
      staffId: session.staffId,
    };
  }

  return {
    kind: 'range',
    range: { ...session.activeRange },
    staffId: session.staffId,
  };
}

export function computeAutoScrollVelocity(
  cursor: number,
  edgeStart: number,
  edgeEnd: number,
  edgeSize: number = SCORE_DRAG_AUTO_SCROLL_EDGE_PX,
  maxSpeed: number = SCORE_DRAG_AUTO_SCROLL_MAX_SPEED_PX,
): number {
  if (edgeSize <= 0 || maxSpeed <= 0 || edgeEnd <= edgeStart) {
    return 0;
  }

  if (cursor < edgeStart + edgeSize) {
    const ratio = Math.min(
      1,
      Math.max(0, (edgeStart + edgeSize - cursor) / edgeSize),
    );
    return -Math.ceil(ratio * maxSpeed);
  }

  if (cursor > edgeEnd - edgeSize) {
    const ratio = Math.min(
      1,
      Math.max(0, (cursor - (edgeEnd - edgeSize)) / edgeSize),
    );
    return Math.ceil(ratio * maxSpeed);
  }

  return 0;
}

export function normalizeSelectionRange(
  range: ScoreElementSelectionRange | null,
  elementCount: number,
): ScoreElementSelectionRange | null {
  if (range === null || elementCount <= 0) {
    return null;
  }

  const maxIndex = elementCount - 1;
  const clampedStart = Math.max(0, Math.min(range.start, maxIndex));
  const clampedEnd = Math.max(0, Math.min(range.end, maxIndex));

  return {
    start: Math.min(clampedStart, clampedEnd),
    end: Math.max(clampedStart, clampedEnd),
  };
}

export function canPasteIntoScoreSelection(args: {
  clipboardLength: number;
  selectedElementIndex: number;
  selectionRange: ScoreElementSelectionRange | null;
}): boolean {
  return (
    args.clipboardLength > 0 &&
    (args.selectedElementIndex >= 0 || args.selectionRange !== null)
  );
}

export function planRangePasteOperation(args: {
  elements: readonly Pick<ScoreElement, 'elementType'>[];
  selectionRange: ScoreElementSelectionRange;
  clipboardLength: number;
}): RangePastePlan | null {
  if (args.clipboardLength <= 0 || args.elements.length === 0) {
    return null;
  }

  const normalizedRange = normalizeSelectionRange(
    args.selectionRange,
    args.elements.length,
  );

  if (normalizedRange === null) {
    return null;
  }

  const removalIndices: number[] = [];

  for (let i = normalizedRange.start; i <= normalizedRange.end; i++) {
    if (args.elements[i].elementType !== ElementType.Empty) {
      removalIndices.push(i);
    }
  }

  const remainingCount = args.elements.length - removalIndices.length;
  const hasTrailingEmpty =
    args.elements[args.elements.length - 1].elementType === ElementType.Empty;
  const maxInsertIndex = hasTrailingEmpty
    ? Math.max(0, remainingCount - 1)
    : remainingCount;
  const insertAtIndex = Math.min(normalizedRange.start, maxInsertIndex);

  return {
    normalizedRange,
    removalIndices,
    insertAtIndex,
    finalSelectedIndex: insertAtIndex + args.clipboardLength - 1,
  };
}

function getElementFromEventTarget(target: EventTarget | null): Element | null {
  if (target instanceof Element) {
    return target;
  }
  if (target instanceof Node) {
    return target.parentElement;
  }
  return null;
}

export function isScoreDragIgnoredTarget(target: EventTarget | null): boolean {
  const element = getElementFromEventTarget(target);

  if (element === null) {
    return true;
  }

  if (element instanceof HTMLElement && element.isContentEditable) {
    return true;
  }

  return element.closest(SCORE_DRAG_IGNORED_SELECTOR) !== null;
}

function readElementMetadata(boxElement: Element): {
  index: number;
  elementType: string;
  staffId: string;
  pageIndex: number;
  lineIndex: number;
  isEmpty: boolean;
} | null {
  const rawIndex = boxElement.getAttribute('data-score-element-index');
  const rawPageIndex = boxElement.getAttribute('data-score-page-index');
  const rawLineIndex = boxElement.getAttribute('data-score-line-index');
  const elementType = boxElement.getAttribute('data-score-element-type');
  const staffId = boxElement.getAttribute('data-score-staff-id');

  if (
    rawIndex === null ||
    rawPageIndex === null ||
    rawLineIndex === null ||
    elementType === null ||
    staffId === null
  ) {
    return null;
  }

  const index = Number(rawIndex);
  const pageIndex = Number(rawPageIndex);
  const lineIndex = Number(rawLineIndex);

  if (
    !Number.isInteger(index) ||
    !Number.isInteger(pageIndex) ||
    !Number.isInteger(lineIndex)
  ) {
    return null;
  }

  return {
    index,
    elementType,
    staffId,
    pageIndex,
    lineIndex,
    isEmpty: elementType === ElementType.Empty,
  };
}

function collectScoreElementHitBoxes(
  container: HTMLElement,
): ScoreElementHitBox[] {
  const boxes = container.querySelectorAll(
    '.element-box[data-score-element-index]',
  );
  const hitBoxes: ScoreElementHitBox[] = [];

  for (const boxElement of boxes) {
    const metadata = readElementMetadata(boxElement);
    if (metadata === null) {
      continue;
    }

    const measureTarget =
      boxElement.querySelector(PRIMARY_NEUME_BOX_SELECTOR) ?? boxElement;
    const domRect = measureTarget.getBoundingClientRect();

    if (domRect.width === 0 && domRect.height === 0) {
      continue;
    }

    hitBoxes.push({
      index: metadata.index,
      staffId: metadata.staffId,
      pageIndex: metadata.pageIndex,
      lineIndex: metadata.lineIndex,
      isEmpty: metadata.isEmpty,
      rect: {
        left: domRect.left,
        top: domRect.top,
        right: domRect.right,
        bottom: domRect.bottom,
      },
    });
  }

  return hitBoxes;
}

function getContainerClientArea(container: HTMLElement): DragRect {
  const rect = container.getBoundingClientRect();
  const left = rect.left + container.clientLeft;
  const top = rect.top + container.clientTop;

  return {
    left,
    top,
    right: left + container.clientWidth,
    bottom: top + container.clientHeight,
  };
}

function blurFocusedElement() {
  const activeElement = document.activeElement;
  if (
    activeElement instanceof HTMLElement &&
    activeElement !== document.body &&
    activeElement !== document.documentElement
  ) {
    activeElement.blur();
  }
}

function clearNativeSelection() {
  window.getSelection()?.removeAllRanges();
}

export interface UseScoreDragSelectionOptions {
  containerRef: Ref<HTMLElement | null>;
  isDisabled?: () => boolean;
  isRtl: () => boolean;
  onDragStart?: () => void;
  onSelectRange: (range: ScoreElementSelectionRange, staffId: string) => void;
  onSelectSingle: (index: number, staffId: string) => void;
  onClearRange?: () => void;
  onCancel?: () => void;
  thresholdPx?: number;
}

export function useScoreDragSelection(options: UseScoreDragSelectionOptions) {
  const isDragging = ref(false);
  const marqueeBox = ref<SelectionMarqueeBox | null>(null);

  let session: DragSelectionSession | null = null;
  let activePointerId: number | null = null;
  let lastEmittedKey: string | null = null;
  let previousContainerUserSelect: string | null = null;
  let autoScrollFrame = 0;
  let clickSuppressTimer: number | null = null;

  const marqueeStyle = computed<CSSProperties | undefined>(() => {
    const box = marqueeBox.value;
    if (box === null) {
      return undefined;
    }

    return {
      position: 'fixed',
      left: `${box.left}px`,
      top: `${box.top}px`,
      width: `${box.width}px`,
      height: `${box.height}px`,
      pointerEvents: 'none',
      zIndex: 40,
      boxSizing: 'border-box',
    };
  });

  function viewportPointToContentPoint(
    container: HTMLElement,
    point: DragPoint,
  ): DragPoint {
    const clientArea = getContainerClientArea(container);
    return {
      x: container.scrollLeft + (point.x - clientArea.left),
      y: container.scrollTop + (point.y - clientArea.top),
    };
  }

  function contentPointToViewportPoint(
    container: HTMLElement,
    contentPoint: DragPoint,
  ): DragPoint {
    const clientArea = getContainerClientArea(container);
    return {
      x: clientArea.left + (contentPoint.x - container.scrollLeft),
      y: clientArea.top + (contentPoint.y - container.scrollTop),
    };
  }

  function suppressNextClick() {
    clearClickSuppressor();

    const handler = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      clearClickSuppressor();
    };

    window.addEventListener('click', handler, true);
    clickSuppressTimer = window.setTimeout(() => {
      window.removeEventListener('click', handler, true);
      clickSuppressTimer = null;
    }, 0);

    activeClickSuppressor = handler;
  }

  let activeClickSuppressor: ((event: MouseEvent) => void) | null = null;

  function clearClickSuppressor() {
    if (activeClickSuppressor !== null) {
      window.removeEventListener('click', activeClickSuppressor, true);
      activeClickSuppressor = null;
    }
    if (clickSuppressTimer !== null) {
      window.clearTimeout(clickSuppressTimer);
      clickSuppressTimer = null;
    }
  }

  function stopAutoScroll() {
    if (autoScrollFrame !== 0) {
      cancelAnimationFrame(autoScrollFrame);
      autoScrollFrame = 0;
    }
  }

  function restoreContainerUserSelect() {
    const container = options.containerRef.value;
    if (container !== null && previousContainerUserSelect !== null) {
      container.style.userSelect = previousContainerUserSelect;
      container.classList.remove('score-drag-selecting');
    }
    previousContainerUserSelect = null;
  }

  function detachWindowListeners() {
    window.removeEventListener('pointermove', onWindowPointerMove);
    window.removeEventListener('pointerup', onWindowPointerUp);
    window.removeEventListener('pointercancel', onWindowPointerCancel);
    window.removeEventListener('selectstart', onWindowSelectStart);
    window.removeEventListener('keydown', onWindowKeydown, true);
    window.removeEventListener('blur', onWindowBlur);
  }

  function resetDragState() {
    stopAutoScroll();
    detachWindowListeners();
    restoreContainerUserSelect();
    session = null;
    activePointerId = null;
    lastEmittedKey = null;
    isDragging.value = false;
    marqueeBox.value = null;
  }

  function updateMarqueeVisual(container: HTMLElement) {
    if (
      session === null ||
      session.phase !== 'dragging' ||
      session.origin !== 'whitespace'
    ) {
      marqueeBox.value = null;
      return;
    }

    const clientArea = getContainerClientArea(container);
    const viewportAnchor = contentPointToViewportPoint(
      container,
      session.anchorContentPoint,
    );
    const rawRect = normalizeDragRect(viewportAnchor, session.currentPoint);
    const clampedRect = clampDragRect(rawRect, clientArea);
    marqueeBox.value = clampedRect === null ? null : toMarqueeBox(clampedRect);
  }

  function resolveHoveredElementAtPoint(
    container: HTMLElement,
    point: DragPoint,
  ): { index: number; staffId: string; isEmpty: boolean } | null {
    const target = document.elementFromPoint(point.x, point.y);
    if (target === null || !container.contains(target)) {
      return null;
    }

    // Wide lyrics, melismas, annotations, and alternate lines belong to their
    // parent .element-box but may visually span adjacent neumes. Fall back to
    // geometric neume-box hit testing when hovering those subelements.
    if (target.closest(HOVER_SUBELEMENT_FALLBACK_SELECTOR) !== null) {
      return null;
    }

    const boxElement = target.closest('.element-box[data-score-element-index]');
    if (boxElement === null) {
      return null;
    }

    const metadata = readElementMetadata(boxElement);
    if (metadata === null) {
      return null;
    }

    return {
      index: metadata.index,
      staffId: metadata.staffId,
      isEmpty: metadata.isEmpty,
    };
  }

  function evaluateDragAtPoint(container: HTMLElement, point: DragPoint) {
    if (session === null) {
      return;
    }

    const clientArea = getContainerClientArea(container);
    const viewportAnchorPoint = contentPointToViewportPoint(
      container,
      session.anchorContentPoint,
    );
    const currentContentPoint = viewportPointToContentPoint(container, point);
    const hovered = resolveHoveredElementAtPoint(container, point);
    const hitBoxes = collectScoreElementHitBoxes(container);
    const anchorIsOffscreen =
      viewportAnchorPoint.y < clientArea.top ||
      viewportAnchorPoint.y > clientArea.bottom;

    const result = stepDragSelectionSession(session, {
      currentPoint: point,
      currentContentPoint,
      viewportAnchorPoint,
      hoveredElementIndex: hovered?.index ?? null,
      hoveredStaffId: hovered?.staffId ?? null,
      hoveredElementIsEmpty: hovered?.isEmpty ?? false,
      hitBoxes,
      rtl: options.isRtl(),
      anchorIsOffscreen,
      thresholdPx: options.thresholdPx,
    });

    session = result.session;

    if (result.enteredDrag) {
      isDragging.value = true;
      previousContainerUserSelect = container.style.userSelect;
      container.style.userSelect = 'none';
      container.classList.add('score-drag-selecting');
      blurFocusedElement();
      clearNativeSelection();
      options.onDragStart?.();
    }

    if (session.phase !== 'dragging') {
      return;
    }

    clearNativeSelection();
    updateMarqueeVisual(container);

    if (result.range !== null && result.staffId !== null) {
      const nextKey = `${result.staffId}:${result.range.start}:${result.range.end}`;
      if (nextKey !== lastEmittedKey) {
        lastEmittedKey = nextKey;
        options.onSelectRange(result.range, result.staffId);
      }
    } else if (session.modifiedSelection && lastEmittedKey !== null) {
      lastEmittedKey = null;
      options.onClearRange?.();
    }
  }

  function scheduleAutoScroll() {
    if (autoScrollFrame !== 0) {
      return;
    }

    const tick = () => {
      autoScrollFrame = 0;

      const container = options.containerRef.value;
      if (
        container === null ||
        session === null ||
        session.phase !== 'dragging'
      ) {
        return;
      }

      const clientArea = getContainerClientArea(container);
      const dy = computeAutoScrollVelocity(
        session.currentPoint.y,
        clientArea.top,
        clientArea.bottom,
      );
      const dx = computeAutoScrollVelocity(
        session.currentPoint.x,
        clientArea.left,
        clientArea.right,
      );

      if (dx === 0 && dy === 0) {
        return;
      }

      const previousScrollTop = container.scrollTop;
      const previousScrollLeft = container.scrollLeft;

      container.scrollTop += dy;
      container.scrollLeft += dx;

      if (
        container.scrollTop !== previousScrollTop ||
        container.scrollLeft !== previousScrollLeft
      ) {
        evaluateDragAtPoint(container, session.currentPoint);
        autoScrollFrame = requestAnimationFrame(tick);
      }
    };

    autoScrollFrame = requestAnimationFrame(tick);
  }

  function commitAndFinish() {
    const currentSession = session;
    const wasDragging = currentSession?.phase === 'dragging';
    const commit =
      currentSession === null
        ? ({ kind: 'none' } as const)
        : finalizeDragSelection(currentSession);
    const shouldRestoreOnEmpty =
      wasDragging &&
      commit.kind === 'none' &&
      currentSession?.modifiedSelection === true;

    resetDragState();

    if (wasDragging) {
      suppressNextClick();
      clearNativeSelection();
    }

    if (commit.kind === 'single') {
      options.onSelectSingle(commit.index, commit.staffId);
    } else if (commit.kind === 'range') {
      options.onSelectRange(commit.range, commit.staffId);
    } else if (shouldRestoreOnEmpty) {
      options.onCancel?.();
    }
  }

  function cancelDrag() {
    const hadChanges =
      session?.phase === 'dragging' && session.modifiedSelection;
    const wasDragging = session?.phase === 'dragging';

    resetDragState();

    if (wasDragging) {
      suppressNextClick();
      clearNativeSelection();
    }

    if (hadChanges) {
      options.onCancel?.();
    }
  }

  function onWindowSelectStart(event: Event) {
    if (session !== null) {
      event.preventDefault();
    }
  }

  function onWindowKeydown(event: KeyboardEvent) {
    if (event.code === 'Escape' && session?.phase === 'dragging') {
      event.preventDefault();
      event.stopPropagation();
      cancelDrag();
    }
  }

  function onWindowBlur() {
    if (session !== null) {
      cancelDrag();
    }
  }

  function onWindowPointerMove(event: PointerEvent) {
    if (session === null || event.pointerId !== activePointerId) {
      return;
    }

    // If the mouse button was released outside the window, finalize cleanly.
    if ((event.buttons & 1) === 0) {
      commitAndFinish();
      return;
    }

    const container = options.containerRef.value;
    if (container === null) {
      cancelDrag();
      return;
    }

    evaluateDragAtPoint(container, { x: event.clientX, y: event.clientY });

    if (session !== null && session.phase === 'dragging') {
      scheduleAutoScroll();
    }
  }

  function onWindowPointerUp(event: PointerEvent) {
    if (session === null || event.pointerId !== activePointerId) {
      return;
    }

    commitAndFinish();
  }

  function onWindowPointerCancel(event: PointerEvent) {
    if (session === null || event.pointerId !== activePointerId) {
      return;
    }

    cancelDrag();
  }

  function onPointerDown(event: PointerEvent) {
    if (options.isDisabled?.()) {
      return;
    }

    // Only primary mouse/pen button without modifier keys begins drag-selection.
    // Touch drags must keep native scrolling intact.
    if (
      event.pointerType === 'touch' ||
      event.button !== 0 ||
      event.shiftKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }

    const container = options.containerRef.value;
    if (container === null) {
      return;
    }

    const startPoint: DragPoint = { x: event.clientX, y: event.clientY };

    // Ignore clicks on native scrollbars or outside the scrollable client box.
    if (
      !isPointInsideClientArea(startPoint, getContainerClientArea(container))
    ) {
      return;
    }

    if (isScoreDragIgnoredTarget(event.target)) {
      return;
    }

    const targetElement = getElementFromEventTarget(event.target);
    const boxElement = targetElement?.closest(
      '.element-box[data-score-element-index]',
    );
    const metadata =
      boxElement != null ? readElementMetadata(boxElement) : null;

    const startOnAnchorElement =
      metadata !== null && DRAG_ANCHOR_ELEMENT_TYPES.has(metadata.elementType);

    let whitespaceStaffId: string | null = null;
    if (!startOnAnchorElement) {
      const lineElement = targetElement?.closest('.line[data-footnote-id]');
      whitespaceStaffId = lineElement?.getAttribute('data-footnote-id') ?? null;
    }

    resetDragState();

    activePointerId = event.pointerId;
    session = createDragSelectionSession({
      origin: startOnAnchorElement ? 'element' : 'whitespace',
      staffId: startOnAnchorElement ? metadata.staffId : whitespaceStaffId,
      anchorIndex: startOnAnchorElement ? metadata.index : null,
      anchorPoint: startPoint,
      anchorContentPoint: viewportPointToContentPoint(container, startPoint),
    });

    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerCancel);
    window.addEventListener('selectstart', onWindowSelectStart);
    window.addEventListener('keydown', onWindowKeydown, true);
    window.addEventListener('blur', onWindowBlur);
  }

  onBeforeUnmount(() => {
    clearClickSuppressor();
    resetDragState();
  });

  return {
    isDragging,
    marqueeBox,
    marqueeStyle,
    onPointerDown,
    cancelDrag,
  };
}

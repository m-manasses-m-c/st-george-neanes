/**
 * Automatic vertical scrolling helpers for audio playback on mobile and desktop.
 *
 * Pure geometry and tracking logic live separately from DOM queries so the
 * scrolling behavior can be verified deterministically without DOM emulation.
 */

export const DEFAULT_MOBILE_ANCHOR_RATIO = 0.25;
export const DEFAULT_MOBILE_TRIGGER_RATIO = 0.35;
export const DEFAULT_MIN_SCROLL_DELTA = 4;
export const DEFAULT_SAME_LINE_TOLERANCE_PX = 12;
export const DEFAULT_USER_SCROLL_COOLDOWN_MS = 2000;
export const DEFAULT_ESTIMATED_LINE_HEIGHT = 72;

export interface ScrollContainerMetrics {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
}

export interface VerticalBounds {
  top: number;
  bottom: number;
}

export interface ScrollSafeInsets {
  top?: number;
  bottom?: number;
}

export interface ComputePlaybackScrollOptions {
  container: ScrollContainerMetrics;
  /** Target element vertical bounds relative to the container's visible viewport top. */
  target: VerticalBounds;
  mobile: boolean;
  insets?: ScrollSafeInsets;
  /** Fraction of safe visible height from top where mobile playback anchors the active line. */
  mobileAnchorRatio?: number;
  /** Fraction of safe visible height from top below which mobile playback scrolls downward. */
  mobileTriggerRatio?: number;
  /** Minimum pixel change required before scrolling, preventing micro-jitter. */
  minScrollDelta?: number;
}

export interface VirtualizedPageBoundsOptions {
  containerTop: number;
  pageRect: VerticalBounds;
  /** Unzoomed vertical position of the element on the page (ScoreElement.y). */
  elementY?: number;
  /** Current score zoom multiplier. */
  zoom?: number;
  /** Estimated unzoomed staff line height in px. */
  estimatedLineHeight?: number;
}

export interface PlaybackScrollTarget {
  page: number;
  line: number;
  elementIndex?: number;
  /** Optional container-content vertical offset fallback when page/line metadata is absent. */
  contentTop?: number;
}

export interface PlaybackScrollTrackerOptions {
  sameLineTolerancePx?: number;
  userScrollCooldownMs?: number;
}

export interface PlaybackScrollElement {
  id: number | null;
  page: number;
  line: number;
  y?: number;
  index?: number;
}

export interface VirtualizedPageState {
  isVisible: boolean;
}

export interface ScrollPlayingElementOptions {
  container: HTMLElement | null;
  element: PlaybackScrollElement | null | undefined;
  mobile: boolean;
  insets?: ScrollSafeInsets;
  pages?: readonly VirtualizedPageState[];
  pageElements?: readonly HTMLElement[] | null;
  zoom?: number;
  estimatedLineHeight?: number;
  elementIndex?: number;
  tracker?: PlaybackScrollTracker;
  behavior?: ScrollBehavior;
  rtl?: boolean;
  mobileAnchorRatio?: number;
  mobileTriggerRatio?: number;
  minScrollDelta?: number;
  /** Optional hook awaited after marking a virtualized page visible (for example, Vue nextTick). */
  afterPageReveal?: () => Promise<void> | void;
  /** Optional timestamp in ms for user-scroll cooldown checks. */
  nowMs?: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes the next vertical scrollTop for a scroll container during playback,
 * or returns null if the active element is already comfortably positioned.
 *
 * Mobile keeps the playing line in the upper-middle band of the safe visible
 * viewport (~25%-35% from the top), advancing smoothly downward as lines
 * progress while leaving room below to read ahead. Desktop scrolls minimally
 * only when the element falls outside the visible safe viewport.
 */
export function computePlaybackScrollTop(
  options: ComputePlaybackScrollOptions,
): number | null {
  const { container, target, mobile } = options;

  if (
    !Number.isFinite(container.scrollTop) ||
    !Number.isFinite(container.clientHeight) ||
    !Number.isFinite(container.scrollHeight) ||
    !Number.isFinite(target.top) ||
    !Number.isFinite(target.bottom) ||
    container.clientHeight <= 0
  ) {
    return null;
  }

  const maxScrollTop = Math.max(
    0,
    container.scrollHeight - container.clientHeight,
  );
  const rawInsetTop = Math.max(0, options.insets?.top ?? 0);
  const rawInsetBottom = Math.max(0, options.insets?.bottom ?? 0);
  const usableHeight = container.clientHeight - rawInsetTop - rawInsetBottom;
  const safeTop = usableHeight > 0 ? rawInsetTop : 0;
  const safeBottom =
    usableHeight > 0
      ? container.clientHeight - rawInsetBottom
      : container.clientHeight;
  const safeHeight = safeBottom - safeTop;

  const targetTop = target.top;
  const targetBottom = Math.max(target.top, target.bottom);
  const targetHeight = targetBottom - targetTop;
  const minScrollDelta = Math.max(
    0,
    options.minScrollDelta ?? DEFAULT_MIN_SCROLL_DELTA,
  );

  let rawScrollTop: number | null = null;

  if (mobile) {
    const anchorRatio = clamp(
      options.mobileAnchorRatio ?? DEFAULT_MOBILE_ANCHOR_RATIO,
      0,
      1,
    );
    const triggerRatio = clamp(
      Math.max(
        anchorRatio,
        options.mobileTriggerRatio ?? DEFAULT_MOBILE_TRIGGER_RATIO,
      ),
      0,
      1,
    );
    const anchorY = safeTop + safeHeight * anchorRatio;
    const triggerY = safeTop + safeHeight * triggerRatio;

    const isAboveSafeTop = targetTop < safeTop;
    const isBelowTrigger = targetTop > triggerY;
    const isClippedAtBottom = targetBottom > safeBottom;

    if (!isAboveSafeTop && !isBelowTrigger && !isClippedAtBottom) {
      return null;
    }

    const maxDesiredTop = Math.max(safeTop, safeBottom - targetHeight);
    const desiredTop = clamp(anchorY, safeTop, maxDesiredTop);
    rawScrollTop = container.scrollTop + (targetTop - desiredTop);
  } else {
    if (targetTop < safeTop) {
      rawScrollTop = container.scrollTop + (targetTop - safeTop);
    } else if (targetBottom > safeBottom) {
      rawScrollTop =
        targetHeight <= safeHeight
          ? container.scrollTop + (targetBottom - safeBottom)
          : container.scrollTop + (targetTop - safeTop);
    }
  }

  if (rawScrollTop === null) {
    return null;
  }

  const nextScrollTop = clamp(rawScrollTop, 0, maxScrollTop);

  if (Math.abs(nextScrollTop - container.scrollTop) < minScrollDelta) {
    return null;
  }

  return nextScrollTop;
}

export interface ComputePlaybackScrollLeftOptions {
  container: { scrollLeft: number; clientWidth: number; scrollWidth: number };
  /** Target horizontal bounds relative to the container's visible left edge. */
  target: { left: number; right: number };
  rtl?: boolean;
}

/**
 * Computes the next scrollLeft when a zoomed-in page is wider than the screen,
 * or returns null if the playing note is comfortably visible. Moves in jumps
 * that leave room to read ahead instead of following every note.
 */
export function computePlaybackScrollLeft(
  options: ComputePlaybackScrollLeftOptions,
): number | null {
  const { container, target, rtl } = options;
  const edge = container.clientWidth * 0.12;
  const visible =
    target.left >= (rtl ? edge : 0) &&
    target.right <= container.clientWidth - (rtl ? 0 : edge);

  if (visible) {
    return null;
  }

  const offset = rtl
    ? target.right - (container.clientWidth - edge)
    : target.left - edge;
  const next = clamp(
    container.scrollLeft + offset,
    0,
    Math.max(0, container.scrollWidth - container.clientWidth),
  );

  return Math.abs(next - container.scrollLeft) < DEFAULT_MIN_SCROLL_DELTA
    ? null
    : next;
}

/**
 * Combines a primary element rect with an optional secondary rect (such as an
 * absolutely positioned lyrics container) into vertical bounds relative to the
 * scroll container's top edge. Collapsed secondary rects are ignored.
 */
export function resolveTargetVerticalBounds(
  containerTop: number,
  primary: VerticalBounds,
  secondary?: VerticalBounds | null,
): VerticalBounds {
  let top = primary.top;
  let bottom = primary.bottom;

  if (secondary != null && secondary.bottom > secondary.top) {
    top = Math.min(top, secondary.top);
    bottom = Math.max(bottom, secondary.bottom);
  }

  return {
    top: top - containerTop,
    bottom: bottom - containerTop,
  };
}

/**
 * Estimates a target element's vertical bounds relative to the container while
 * its page is still virtualized (page DOM exists at full zoomed height, but
 * inner score elements have not been mounted yet).
 */
export function estimateVirtualizedElementBounds(
  options: VirtualizedPageBoundsOptions,
): VerticalBounds {
  const { containerTop, pageRect, elementY, zoom } = options;
  const pageHeight = Math.max(0, pageRect.bottom - pageRect.top);
  const hasPosition =
    elementY != null &&
    Number.isFinite(elementY) &&
    elementY >= 0 &&
    zoom != null &&
    Number.isFinite(zoom) &&
    zoom > 0;

  if (!hasPosition) {
    return {
      top: pageRect.top - containerTop,
      bottom: pageRect.bottom - containerTop,
    };
  }

  const scaledOffset = clamp(elementY * zoom, 0, pageHeight);
  const estimatedHeight = Math.max(
    1,
    (options.estimatedLineHeight ?? DEFAULT_ESTIMATED_LINE_HEIGHT) * zoom,
  );
  const top = pageRect.top - containerTop + scaledOffset;
  const bottom = Math.min(
    pageRect.bottom - containerTop,
    top + estimatedHeight,
  );

  return { top, bottom };
}

/**
 * Resolves the scroll behavior while respecting prefers-reduced-motion.
 */
export function resolvePlaybackScrollBehavior(
  behavior?: ScrollBehavior,
): ScrollBehavior {
  if (behavior !== undefined) {
    return behavior;
  }

  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return 'auto';
  }

  return 'smooth';
}

/**
 * Tracks line transitions, loop restarts, user manual scroll cooldowns, and
 * async virtualized-page scroll requests so playback scrolls smoothly
 * line-by-line instead of spamming scrollTo on every note.
 */
export class PlaybackScrollTracker {
  private lastPage: number | null = null;
  private lastLine: number | null = null;
  private lastElementIndex: number | null = null;
  private lastContentTop: number | null = null;
  private pausedUntilMs = 0;
  private requestId = 0;

  private readonly sameLineTolerancePx: number;
  private readonly userScrollCooldownMs: number;

  constructor(options: PlaybackScrollTrackerOptions = {}) {
    this.sameLineTolerancePx = Math.max(
      0,
      options.sameLineTolerancePx ?? DEFAULT_SAME_LINE_TOLERANCE_PX,
    );
    this.userScrollCooldownMs = Math.max(
      0,
      options.userScrollCooldownMs ?? DEFAULT_USER_SCROLL_COOLDOWN_MS,
    );
  }

  public get currentRequestId(): number {
    return this.requestId;
  }

  public isCurrentRequest(requestId: number): boolean {
    return requestId === this.requestId;
  }

  public isPausedByUser(nowMs: number = Date.now()): boolean {
    return nowMs < this.pausedUntilMs;
  }

  /**
   * Pauses automatic scrolling briefly after manual user touch/wheel scrolling
   * and cancels any pending async virtualized-page refinement.
   */
  public markUserScroll(
    nowMs: number = Date.now(),
    cooldownMs: number = this.userScrollCooldownMs,
  ): void {
    this.pausedUntilMs = Math.max(
      this.pausedUntilMs,
      nowMs + Math.max(0, cooldownMs),
    );
    this.requestId++;
  }

  /**
   * Returns true when playback should evaluate scrolling for `target`, and
   * false when playback is still progressing along the same staff line or
   * paused for a recent manual scroll.
   */
  public shouldScroll(
    target: PlaybackScrollTarget,
    nowMs: number = Date.now(),
  ): boolean {
    if (nowMs < this.pausedUntilMs) {
      return false;
    }

    const isBackwardJump =
      target.elementIndex != null &&
      this.lastElementIndex != null &&
      target.elementIndex < this.lastElementIndex;

    if (isBackwardJump) {
      return true;
    }

    if (
      this.lastPage === null &&
      this.lastLine === null &&
      this.lastContentTop === null
    ) {
      return true;
    }

    if (
      target.page > 0 &&
      target.line > 0 &&
      this.lastPage !== null &&
      this.lastLine !== null
    ) {
      if (target.page !== this.lastPage || target.line !== this.lastLine) {
        return true;
      }

      this.advanceElementIndex(target.elementIndex);
      return false;
    }

    if (target.contentTop === undefined || this.lastContentTop === null) {
      return true;
    }

    if (
      Math.abs(target.contentTop - this.lastContentTop) >
      this.sameLineTolerancePx
    ) {
      return true;
    }

    this.advanceElementIndex(target.elementIndex);
    return false;
  }

  /**
   * Records that playback scrolling has been evaluated for `target`, returning
   * a fresh request token for any deferred post-render refinement.
   */
  public recordHandled(target: PlaybackScrollTarget): number {
    this.lastPage = target.page > 0 ? target.page : null;
    this.lastLine = target.line > 0 ? target.line : null;
    this.lastElementIndex = target.elementIndex ?? null;
    this.lastContentTop = target.contentTop ?? null;
    this.requestId++;
    return this.requestId;
  }

  /**
   * Clears tracked line state and cancels pending async scroll refinements.
   * Call when playback starts, stops, resumes, or switches documents.
   */
  public reset(): void {
    this.lastPage = null;
    this.lastLine = null;
    this.lastElementIndex = null;
    this.lastContentTop = null;
    this.pausedUntilMs = 0;
    this.requestId++;
  }

  private advanceElementIndex(elementIndex: number | undefined): void {
    if (
      elementIndex != null &&
      (this.lastElementIndex === null || elementIndex > this.lastElementIndex)
    ) {
      this.lastElementIndex = elementIndex;
    }
  }
}

function computeNextScrollLeft(
  container: HTMLElement,
  targetElement: HTMLElement,
  rtl: boolean | undefined,
): number | null {
  const origin = container.getBoundingClientRect().left + container.clientLeft;
  const rect = targetElement.getBoundingClientRect();

  return computePlaybackScrollLeft({
    container,
    target: { left: rect.left - origin, right: rect.right - origin },
    rtl,
  });
}

function measureMountedElementBounds(
  container: HTMLElement,
  targetElement: HTMLElement,
): VerticalBounds {
  const containerRect = container.getBoundingClientRect();
  const boxRect = targetElement.getBoundingClientRect();
  const lyricsElement =
    targetElement.querySelector<HTMLElement>('.lyrics-container');
  const lyricsRect = lyricsElement?.getBoundingClientRect() ?? null;

  return resolveTargetVerticalBounds(
    containerRect.top + container.clientTop,
    boxRect,
    lyricsRect,
  );
}

/**
 * Scrolls `container` so the currently playing score element stays comfortably
 * visible. Handles virtualized pages by revealing the page, scrolling toward
 * the estimated element position immediately, and refining to the exact mounted
 * element on the next animation frame.
 */
export function scrollPlayingElementIntoView(
  options: ScrollPlayingElementOptions,
): boolean {
  const { container, element, mobile } = options;

  if (container == null || element == null) {
    return false;
  }

  const elementIndex = options.elementIndex ?? element.index;
  const nowMs = options.nowMs ?? Date.now();
  const hasPageLineMetadata = element.page > 0 && element.line > 0;

  if (options.tracker?.isPausedByUser(nowMs)) {
    return false;
  }

  const pageIndex = element.page - 1;
  const pageElement =
    pageIndex >= 0 ? options.pageElements?.[pageIndex] : undefined;
  const selector = element.id != null ? `#element-${element.id}` : null;
  const findTarget = (): HTMLElement | null => {
    if (selector === null) {
      return null;
    }
    return (
      pageElement?.querySelector<HTMLElement>(selector) ??
      container.querySelector<HTMLElement>(selector)
    );
  };

  const targetElement = findTarget();
  const nextScrollLeft =
    targetElement == null
      ? null
      : computeNextScrollLeft(container, targetElement, options.rtl);

  // Notes on the same line only move the page when it has to pan sideways.
  if (
    options.tracker != null &&
    hasPageLineMetadata &&
    !options.tracker.shouldScroll(
      {
        page: element.page,
        line: element.line,
        elementIndex,
      },
      nowMs,
    ) &&
    nextScrollLeft === null
  ) {
    return false;
  }

  if (targetElement != null) {
    const bounds = measureMountedElementBounds(container, targetElement);
    const contentTop = container.scrollTop + bounds.top;

    if (
      options.tracker != null &&
      !hasPageLineMetadata &&
      !options.tracker.shouldScroll(
        {
          page: element.page,
          line: element.line,
          elementIndex,
          contentTop,
        },
        nowMs,
      )
    ) {
      return false;
    }

    const nextScrollTop = computePlaybackScrollTop({
      container: {
        scrollTop: container.scrollTop,
        clientHeight: container.clientHeight,
        scrollHeight: container.scrollHeight,
      },
      target: bounds,
      mobile,
      insets: options.insets,
      mobileAnchorRatio: options.mobileAnchorRatio,
      mobileTriggerRatio: options.mobileTriggerRatio,
      minScrollDelta: options.minScrollDelta,
    });

    options.tracker?.recordHandled({
      page: element.page,
      line: element.line,
      elementIndex,
      contentTop,
    });

    if (nextScrollTop === null && nextScrollLeft === null) {
      return false;
    }

    container.scrollTo({
      top: nextScrollTop ?? undefined,
      left: nextScrollLeft ?? undefined,
      behavior: resolvePlaybackScrollBehavior(options.behavior),
    });
    return true;
  }

  // Fallback for virtualized pages whose inner ScorePageContent is not mounted.
  const page = pageIndex >= 0 ? options.pages?.[pageIndex] : undefined;

  if (page == null && pageElement == null) {
    return false;
  }

  if (page != null && !page.isVisible) {
    page.isVisible = true;
  }

  let initialScrollTop: number | null = null;
  let estimatedContentTop: number | undefined;

  if (pageElement != null) {
    const containerRect = container.getBoundingClientRect();
    const pageRect = pageElement.getBoundingClientRect();
    const estimatedBounds = estimateVirtualizedElementBounds({
      containerTop: containerRect.top + container.clientTop,
      pageRect,
      elementY: element.y,
      zoom: options.zoom,
      estimatedLineHeight: options.estimatedLineHeight,
    });
    estimatedContentTop = container.scrollTop + estimatedBounds.top;

    if (
      options.tracker != null &&
      !hasPageLineMetadata &&
      !options.tracker.shouldScroll(
        {
          page: element.page,
          line: element.line,
          elementIndex,
          contentTop: estimatedContentTop,
        },
        nowMs,
      )
    ) {
      return false;
    }

    initialScrollTop = computePlaybackScrollTop({
      container: {
        scrollTop: container.scrollTop,
        clientHeight: container.clientHeight,
        scrollHeight: container.scrollHeight,
      },
      target: estimatedBounds,
      mobile,
      insets: options.insets,
      mobileAnchorRatio: options.mobileAnchorRatio,
      mobileTriggerRatio: options.mobileTriggerRatio,
      minScrollDelta: options.minScrollDelta,
    });

    if (initialScrollTop !== null) {
      container.scrollTo({
        top: initialScrollTop,
        behavior: resolvePlaybackScrollBehavior(options.behavior),
      });
    }
  }

  const requestId =
    options.tracker?.recordHandled({
      page: element.page,
      line: element.line,
      elementIndex,
      contentTop: estimatedContentTop,
    }) ?? null;

  if (selector !== null) {
    const minDelta = Math.max(
      0,
      options.minScrollDelta ?? DEFAULT_MIN_SCROLL_DELTA,
    );

    const refine = () => {
      if (
        requestId !== null &&
        options.tracker != null &&
        !options.tracker.isCurrentRequest(requestId)
      ) {
        return;
      }

      if (!container.isConnected) {
        return;
      }

      const mountedTarget = findTarget();
      if (mountedTarget == null) {
        return;
      }

      const bounds = measureMountedElementBounds(container, mountedTarget);
      const refinedScrollTop = computePlaybackScrollTop({
        container: {
          scrollTop: container.scrollTop,
          clientHeight: container.clientHeight,
          scrollHeight: container.scrollHeight,
        },
        target: bounds,
        mobile,
        insets: options.insets,
        mobileAnchorRatio: options.mobileAnchorRatio,
        mobileTriggerRatio: options.mobileTriggerRatio,
        minScrollDelta: options.minScrollDelta,
      });

      const refinedScrollLeft = computeNextScrollLeft(
        container,
        mountedTarget,
        options.rtl,
      );

      if (refinedScrollTop === null && refinedScrollLeft === null) {
        return;
      }

      if (
        refinedScrollLeft === null &&
        refinedScrollTop !== null &&
        initialScrollTop !== null &&
        Math.abs(refinedScrollTop - initialScrollTop) < minDelta
      ) {
        return;
      }

      container.scrollTo({
        top: refinedScrollTop ?? undefined,
        left: refinedScrollLeft ?? undefined,
        behavior: resolvePlaybackScrollBehavior(options.behavior),
      });
    };

    const scheduleFrame = () => {
      if (
        typeof window !== 'undefined' &&
        typeof window.requestAnimationFrame === 'function'
      ) {
        window.requestAnimationFrame(refine);
      } else {
        refine();
      }
    };

    if (options.afterPageReveal != null) {
      void Promise.resolve(options.afterPageReveal()).then(scheduleFrame);
    } else {
      scheduleFrame();
    }
  }

  return initialScrollTop !== null || page != null;
}

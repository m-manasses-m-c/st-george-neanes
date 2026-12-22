import { describe, expect, it } from 'vitest';

import {
  computePlaybackScrollLeft,
  computePlaybackScrollTop,
  DEFAULT_MOBILE_ANCHOR_RATIO,
  DEFAULT_MOBILE_TRIGGER_RATIO,
  estimateVirtualizedElementBounds,
  PlaybackScrollTracker,
  resolvePlaybackScrollBehavior,
  resolveTargetVerticalBounds,
} from './playbackScroll';

describe('computePlaybackScrollTop (mobile)', () => {
  it('stays calm while notes remain inside the upper-middle reading band', () => {
    const container = {
      scrollTop: 0,
      clientHeight: 600,
      scrollHeight: 2400,
    };

    // With default ratios (0.25 anchor = 150px, 0.35 trigger = 210px),
    // lines 1-3 sit comfortably in [0, 210] without scrolling.
    expect(
      computePlaybackScrollTop({
        container,
        target: { top: 40, bottom: 100 },
        mobile: true,
      }),
    ).toBeNull();
    expect(
      computePlaybackScrollTop({
        container,
        target: { top: 150, bottom: 210 },
        mobile: true,
      }),
    ).toBeNull();
    expect(
      computePlaybackScrollTop({
        container,
        target: { top: 210, bottom: 270 },
        mobile: true,
      }),
    ).toBeNull();
  });

  it('avoids micro-jitter when consecutive notes on the same line vary slightly in height', () => {
    const container = {
      scrollTop: 200,
      clientHeight: 600,
      scrollHeight: 2400,
    };

    // Active line is anchored near 25% (150px); notes with tall marks or lyrics
    // that shift top/bottom by several pixels remain inside the calm band.
    const sameLineVariants = [
      { top: 142, bottom: 205 },
      { top: 150, bottom: 214 },
      { top: 158, bottom: 222 },
      { top: 146, bottom: 230 },
    ];

    for (const target of sameLineVariants) {
      expect(
        computePlaybackScrollTop({ container, target, mobile: true }),
      ).toBeNull();
    }
  });

  it('scrolls smoothly downward line by line and across pages', () => {
    // Simulate a multi-page score (each line 90px apart, 65px tall) in a 600px viewport.
    const clientHeight = 600;
    const scrollHeight = 3200;
    const lineHeight = 65;
    const lineContentTops = [
      // Page 1 lines
      60, 150, 240, 330, 420, 510, 600, 690,
      // Page 2 lines (after page gap + top margin)
      1120, 1210, 1300,
    ];

    let scrollTop = 0;
    const scrollHistory: number[] = [];

    for (const contentTop of lineContentTops) {
      const next = computePlaybackScrollTop({
        container: { scrollTop, clientHeight, scrollHeight },
        target: {
          top: contentTop - scrollTop,
          bottom: contentTop + lineHeight - scrollTop,
        },
        mobile: true,
      });

      if (next !== null) {
        expect(next).toBeGreaterThan(scrollTop);
        scrollTop = next;
        scrollHistory.push(scrollTop);

        // After scrolling, the active line sits at the 25% anchor (150px).
        expect(contentTop - scrollTop).toBeCloseTo(
          clientHeight * DEFAULT_MOBILE_ANCHOR_RATIO,
          5,
        );
      }
    }

    // Lines at 60 and 150 did not scroll; lines from 240 onward scrolled smoothly,
    // including the page transition from 690 to 1120.
    expect(scrollHistory).toEqual([
      90, 180, 270, 360, 450, 540, 970, 1060, 1150,
    ]);
  });

  it('scrolls upward when playback loops back or jumps to an earlier line or page', () => {
    const clientHeight = 600;
    const scrollHeight = 2400;

    // Loop restart to an exercise starting mid-document (contentTop = 480)
    // while scrolled down at 960.
    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 960, clientHeight, scrollHeight },
        target: { top: 480 - 960, bottom: 540 - 960 },
        mobile: true,
      }),
    ).toBe(330);

    // Loop restart back to page 1 line 1 (contentTop = 60) clamps cleanly to 0.
    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 960, clientHeight, scrollHeight },
        target: { top: 60 - 960, bottom: 120 - 960 },
        mobile: true,
      }),
    ).toBe(0);

    // Partially clipped note above the top edge also scrolls upward to the anchor.
    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 500, clientHeight, scrollHeight },
        target: { top: -12, bottom: 48 },
        mobile: true,
      }),
    ).toBe(338);
  });

  it('accounts for top and bottom overlay insets such as a mobile playback bar', () => {
    // Viewport height 600, top bar inset 52px, bottom playback bar inset 148px
    // -> safe area [52, 452], safe height 400.
    // Anchor = 52 + 400 * 0.25 = 152, Trigger = 52 + 400 * 0.35 = 192.
    const container = {
      scrollTop: 300,
      clientHeight: 600,
      scrollHeight: 2400,
    };
    const insets = { top: 52, bottom: 148 };

    // Inside safe upper-middle band [52, 192] with bottom <= 452: calm.
    expect(
      computePlaybackScrollTop({
        container,
        target: { top: 160, bottom: 230 },
        mobile: true,
        insets,
      }),
    ).toBeNull();

    // Above safeTop (hidden behind top bar): scrolls upward to anchor 152.
    expect(
      computePlaybackScrollTop({
        container,
        target: { top: 30, bottom: 90 },
        mobile: true,
        insets,
      }),
    ).toBe(178);

    // Past trigger (200 > 192): scrolls downward to anchor 152.
    expect(
      computePlaybackScrollTop({
        container,
        target: { top: 200, bottom: 260 },
        mobile: true,
        insets,
      }),
    ).toBe(348);

    // Tall element whose top (180) is above trigger (192) but whose lyrics extend
    // under the bottom playback bar (bottom 470 > 452): scrolls to clear bottom bar.
    expect(
      computePlaybackScrollTop({
        container,
        target: { top: 180, bottom: 470 },
        mobile: true,
        insets,
      }),
    ).toBe(328);
  });

  it('keeps a tall element completely inside a short landscape viewport when possible', () => {
    // Landscape phone viewport: safe height 220, tall element height 180.
    // Anchor would be 55, placing bottom at 235 > 220, so desiredTop clamps to 40.
    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 100, clientHeight: 220, scrollHeight: 1500 },
        target: { top: 110, bottom: 290 },
        mobile: true,
      }),
    ).toBe(170);

    // Element taller than the entire viewport aligns its top to safeTop (16).
    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 100, clientHeight: 200, scrollHeight: 1500 },
        target: { top: 110, bottom: 360 },
        mobile: true,
        insets: { top: 16, bottom: 24 },
      }),
    ).toBe(194);
  });

  it('clamps to [0, maxScrollTop] and returns null when already at bounds or non-scrollable', () => {
    // Near top of page, target clipped above safeTop clamps to 0.
    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 20, clientHeight: 600, scrollHeight: 2000 },
        target: { top: -5, bottom: 55 },
        mobile: true,
      }),
    ).toBe(0);

    // Already at scrollTop = 0, clamping to 0 produces zero delta -> null.
    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 0, clientHeight: 600, scrollHeight: 2000 },
        target: { top: -5, bottom: 55 },
        mobile: true,
      }),
    ).toBeNull();

    // Near bottom of score (maxScrollTop = 1400): clamps to 1400.
    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 1320, clientHeight: 600, scrollHeight: 2000 },
        target: { top: 450, bottom: 520 },
        mobile: true,
      }),
    ).toBe(1400);

    // Already at maxScrollTop = 1400 -> null (no redundant scroll).
    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 1400, clientHeight: 600, scrollHeight: 2000 },
        target: { top: 450, bottom: 520 },
        mobile: true,
      }),
    ).toBeNull();

    // Content fits completely in viewport (maxScrollTop = 0) -> null.
    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 0, clientHeight: 600, scrollHeight: 500 },
        target: { top: 350, bottom: 420 },
        mobile: true,
      }),
    ).toBeNull();

    // Zero or invalid container height -> null.
    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 0, clientHeight: 0, scrollHeight: 2000 },
        target: { top: 350, bottom: 420 },
        mobile: true,
      }),
    ).toBeNull();
  });

  it('handles oversized insets and sub-threshold deltas gracefully', () => {
    // Insets that exceed clientHeight fall back cleanly to the full viewport.
    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 100, clientHeight: 200, scrollHeight: 1000 },
        target: { top: 150, bottom: 190 },
        mobile: true,
        insets: { top: 120, bottom: 120 },
      }),
    ).toBe(200);

    // Movement smaller than minScrollDelta is suppressed.
    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 100, clientHeight: 600, scrollHeight: 2000 },
        target: { top: 153, bottom: 210 },
        mobile: true,
        mobileAnchorRatio: 0.25,
        mobileTriggerRatio: 0.25,
        minScrollDelta: 4,
      }),
    ).toBeNull();
  });
});

describe('computePlaybackScrollTop (desktop)', () => {
  it('only scrolls when the target falls outside the visible safe band', () => {
    const container = {
      scrollTop: 200,
      clientHeight: 800,
      scrollHeight: 3000,
    };

    // Visible in upper, middle, or lower viewport -> calm on desktop.
    expect(
      computePlaybackScrollTop({
        container,
        target: { top: 10, bottom: 80 },
        mobile: false,
      }),
    ).toBeNull();
    expect(
      computePlaybackScrollTop({
        container,
        target: { top: 420, bottom: 490 },
        mobile: false,
      }),
    ).toBeNull();
    expect(
      computePlaybackScrollTop({
        container,
        target: { top: 720, bottom: 800 },
        mobile: false,
      }),
    ).toBeNull();
  });

  it('scrolls minimally downward or upward to bring offscreen elements into view', () => {
    const container = {
      scrollTop: 200,
      clientHeight: 800,
      scrollHeight: 3000,
    };

    // Partially below bottom edge (bottom = 845 > 800): scrolls down by 45px.
    expect(
      computePlaybackScrollTop({
        container,
        target: { top: 775, bottom: 845 },
        mobile: false,
      }),
    ).toBe(245);

    // Above top edge (top = -60 < 0): scrolls up by 60px.
    expect(
      computePlaybackScrollTop({
        container,
        target: { top: -60, bottom: 10 },
        mobile: false,
      }),
    ).toBe(140);

    // Respects optional top/bottom breathing insets on desktop.
    expect(
      computePlaybackScrollTop({
        container,
        target: { top: 740, bottom: 795 },
        mobile: false,
        insets: { top: 12, bottom: 12 },
      }),
    ).toBe(207);

    // Element taller than desktop viewport aligns its top to safeTop.
    expect(
      computePlaybackScrollTop({
        container,
        target: { top: 150, bottom: 1100 },
        mobile: false,
        insets: { top: 10, bottom: 10 },
      }),
    ).toBe(340);
  });

  it('clamps desktop scroll targets to [0, maxScrollTop]', () => {
    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 30, clientHeight: 800, scrollHeight: 2000 },
        target: { top: -100, bottom: -30 },
        mobile: false,
      }),
    ).toBe(0);

    expect(
      computePlaybackScrollTop({
        container: { scrollTop: 1150, clientHeight: 800, scrollHeight: 2000 },
        target: { top: 900, bottom: 960 },
        mobile: false,
      }),
    ).toBe(1200);
  });
});

describe('PlaybackScrollTracker', () => {
  it('stays calm on consecutive notes on the same line and scrolls on line changes', () => {
    const tracker = new PlaybackScrollTracker();

    // First note on page 1, line 1 triggers evaluation.
    expect(
      tracker.shouldScroll({ page: 1, line: 1, elementIndex: 0 }, 100),
    ).toBe(true);
    tracker.recordHandled({ page: 1, line: 1, elementIndex: 0 });

    // Compound neume emitting a second event for the same elementIndex stays calm.
    expect(
      tracker.shouldScroll({ page: 1, line: 1, elementIndex: 0 }, 150),
    ).toBe(false);

    // Subsequent notes on the same line stay calm.
    expect(
      tracker.shouldScroll({ page: 1, line: 1, elementIndex: 1 }, 200),
    ).toBe(false);
    expect(
      tracker.shouldScroll({ page: 1, line: 1, elementIndex: 2 }, 300),
    ).toBe(false);

    // Moving to line 2 triggers scroll evaluation.
    expect(
      tracker.shouldScroll({ page: 1, line: 2, elementIndex: 3 }, 400),
    ).toBe(true);
    tracker.recordHandled({ page: 1, line: 2, elementIndex: 3 });

    // Moving to page 2, line 1 triggers scroll evaluation.
    expect(
      tracker.shouldScroll({ page: 2, line: 1, elementIndex: 20 }, 900),
    ).toBe(true);
  });

  it('detects loop-back jumps across lines and within a single looped line', () => {
    const tracker = new PlaybackScrollTracker();

    expect(
      tracker.shouldScroll({ page: 1, line: 1, elementIndex: 5 }, 100),
    ).toBe(true);
    tracker.recordHandled({ page: 1, line: 1, elementIndex: 5 });

    // Advance along the same single line.
    expect(
      tracker.shouldScroll({ page: 1, line: 1, elementIndex: 6 }, 200),
    ).toBe(false);
    expect(
      tracker.shouldScroll({ page: 1, line: 1, elementIndex: 7 }, 300),
    ).toBe(false);

    // Loop back to elementIndex 5 on the same line is recognized as a backward jump.
    expect(
      tracker.shouldScroll({ page: 1, line: 1, elementIndex: 5 }, 400),
    ).toBe(true);
    tracker.recordHandled({ page: 1, line: 1, elementIndex: 5 });

    // Multi-page loop back to an earlier page/line also triggers evaluation.
    tracker.recordHandled({ page: 3, line: 4, elementIndex: 80 });
    expect(
      tracker.shouldScroll({ page: 1, line: 2, elementIndex: 10 }, 500),
    ).toBe(true);
  });

  it('falls back to vertical contentTop tolerance when page/line metadata is absent', () => {
    const tracker = new PlaybackScrollTracker({ sameLineTolerancePx: 12 });

    expect(
      tracker.shouldScroll({ page: 0, line: 0, contentTop: 200 }, 100),
    ).toBe(true);
    tracker.recordHandled({ page: 0, line: 0, contentTop: 200 });

    // Minor vertical jitter within tolerance stays calm.
    expect(
      tracker.shouldScroll({ page: 0, line: 0, contentTop: 208 }, 200),
    ).toBe(false);
    expect(
      tracker.shouldScroll({ page: 0, line: 0, contentTop: 192 }, 300),
    ).toBe(false);

    // Moving to a new line beyond tolerance triggers scroll.
    expect(
      tracker.shouldScroll({ page: 0, line: 0, contentTop: 280 }, 400),
    ).toBe(true);
  });

  it('pauses briefly for manual user scrolling and resumes smoothly afterward', () => {
    const tracker = new PlaybackScrollTracker({ userScrollCooldownMs: 2000 });

    tracker.recordHandled({ page: 1, line: 1, elementIndex: 0 });
    const pendingToken = tracker.currentRequestId;

    // User drags the score at t = 1000ms.
    tracker.markUserScroll(1000);
    expect(tracker.isPausedByUser(1500)).toBe(true);
    expect(tracker.isCurrentRequest(pendingToken)).toBe(false);

    // Line 2 begins during cooldown: skipped without losing the pending line change.
    expect(
      tracker.shouldScroll({ page: 1, line: 2, elementIndex: 5 }, 1800),
    ).toBe(false);

    // Cooldown ends at t = 3000ms: playback catches up to line 2 immediately.
    expect(tracker.isPausedByUser(3000)).toBe(false);
    expect(
      tracker.shouldScroll({ page: 1, line: 2, elementIndex: 6 }, 3000),
    ).toBe(true);
  });

  it('tracks async request invalidation on reset and new lines while keeping same-line requests alive', () => {
    const tracker = new PlaybackScrollTracker();

    const token = tracker.recordHandled({ page: 4, line: 1, elementIndex: 50 });
    expect(tracker.isCurrentRequest(token)).toBe(true);

    // Same-line skip must not invalidate the pending page-reveal refinement.
    expect(
      tracker.shouldScroll({ page: 4, line: 1, elementIndex: 51 }, 100),
    ).toBe(false);
    expect(tracker.isCurrentRequest(token)).toBe(true);

    // Handling a new line invalidates the previous token.
    const nextToken = tracker.recordHandled({
      page: 4,
      line: 2,
      elementIndex: 60,
    });
    expect(tracker.isCurrentRequest(token)).toBe(false);
    expect(tracker.isCurrentRequest(nextToken)).toBe(true);

    // Reset clears tracked state and invalidates active tokens.
    tracker.reset();
    expect(tracker.isCurrentRequest(nextToken)).toBe(false);
    expect(
      tracker.shouldScroll({ page: 4, line: 2, elementIndex: 60 }, 200),
    ).toBe(true);
  });
});

describe('geometry and behavior helpers', () => {
  it('combines primary neume bounds with absolutely positioned lyrics bounds', () => {
    expect(
      resolveTargetVerticalBounds(
        100,
        { top: 240, bottom: 280 },
        { top: 275, bottom: 315 },
      ),
    ).toEqual({ top: 140, bottom: 215 });

    // Ignores collapsed secondary boxes (such as display: none returning 0,0).
    expect(
      resolveTargetVerticalBounds(
        100,
        { top: 240, bottom: 280 },
        { top: 0, bottom: 0 },
      ),
    ).toEqual({ top: 140, bottom: 180 });
  });

  it('estimates virtualized element bounds using zoomed page coordinates', () => {
    expect(
      estimateVirtualizedElementBounds({
        containerTop: 50,
        pageRect: { top: 850, bottom: 1378 },
        elementY: 400,
        zoom: 0.5,
        estimatedLineHeight: 80,
      }),
    ).toEqual({ top: 1000, bottom: 1040 });

    // Falls back to the full page rect when elementY or zoom is unavailable.
    expect(
      estimateVirtualizedElementBounds({
        containerTop: 50,
        pageRect: { top: 850, bottom: 1378 },
      }),
    ).toEqual({ top: 800, bottom: 1328 });
  });

  it('resolves scroll behavior defaults and explicit overrides', () => {
    expect(DEFAULT_MOBILE_ANCHOR_RATIO).toBeLessThan(
      DEFAULT_MOBILE_TRIGGER_RATIO,
    );
    expect(resolvePlaybackScrollBehavior('auto')).toBe('auto');
    expect(resolvePlaybackScrollBehavior('smooth')).toBe('smooth');
    expect(resolvePlaybackScrollBehavior()).toBe('smooth');
  });
});

describe('computePlaybackScrollLeft', () => {
  const container = { scrollLeft: 0, clientWidth: 400, scrollWidth: 1000 };

  it('stays still while the note is visible', () => {
    expect(
      computePlaybackScrollLeft({ container, target: { left: 40, right: 80 } }),
    ).toBeNull();
  });

  it('jumps ahead when the note nears the reading edge', () => {
    expect(
      computePlaybackScrollLeft({
        container,
        target: { left: 348, right: 380 },
      }),
    ).toBe(300);
  });

  it('returns to the start for the next line', () => {
    expect(
      computePlaybackScrollLeft({
        container: { ...container, scrollLeft: 600 },
        target: { left: -560, right: -520 },
      }),
    ).toBe(0);
  });

  it('reads right to left in Melkite scores', () => {
    expect(
      computePlaybackScrollLeft({
        container: { ...container, scrollLeft: 600 },
        target: { left: 20, right: 52 },
        rtl: true,
      }),
    ).toBe(300);
  });

  it('does not move a page that fits the screen', () => {
    expect(
      computePlaybackScrollLeft({
        container: { ...container, scrollWidth: 400 },
        target: { left: 370, right: 395 },
      }),
    ).toBeNull();
  });
});

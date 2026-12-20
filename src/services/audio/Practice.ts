import {
  ElementType,
  isBlockElement,
  type ScoreElement,
  type TextBoxElement,
} from '@/models/Element';
import type { ScoreElementSelectionRange } from '@/models/ScoreElementSelectionRange';

export interface PracticeUnit extends ScoreElementSelectionRange {
  title: string;
}

// Section titles followed by mode keys survive save, undo and reordering.
// Keep the title and final martyria inside the inclusive cursor range.
export function getPracticeUnits(
  elements: readonly ScoreElement[],
): PracticeUnit[] {
  const units: PracticeUnit[] = [];
  for (const [start, element] of elements.entries()) {
    if (
      element.elementType !== ElementType.TextBox ||
      (element as TextBoxElement).runningMarkerRole !== 'section' ||
      elements[start + 1]?.elementType !== ElementType.ModeKey
    ) {
      continue;
    }
    let end = start + 1;
    let hasNote = false;
    while (end + 1 < elements.length) {
      const next = elements[end + 1];
      if (isBlockElement(next) || next.elementType === ElementType.Empty) {
        break;
      }
      if (next.elementType === ElementType.Note) {
        hasNote = true;
      }
      end++;
    }
    if (hasNote) {
      units.push({ start, end, title: (element as TextBoxElement).content });
    }
  }
  return units;
}

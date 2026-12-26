import {
  EmptyElement,
  NoteElement,
  type ScoreElement,
  TextBoxElement,
} from '@/models/Element';
import { getTextBoxParagraphStyleFallbackId } from '@/models/ParagraphStyle';

import {
  createInterpretationRule,
  type InterpretationRule,
  type InterpretationSign,
  toInterpretationSign,
  toPreviewNote,
} from './Interpretation';

export function ruleSeparator() {
  const separator = new TextBoxElement();
  separator.inline = true;
  separator.content = '=';
  separator.paragraphStyleId = getTextBoxParagraphStyleFallbackId(true);
  separator.fontSize = 24;
  return separator;
}

export function isRuleSeparator(element: ScoreElement) {
  return (
    element instanceof TextBoxElement &&
    element.inline &&
    element.content.trim() === '='
  );
}

// A separator belongs to the current explicit line, including when it
// carries the break itself. Wrapping the page does not start a new rule.
export function ruleActionAt(elements: readonly ScoreElement[], index: number) {
  const current = elements[index];
  if (!current) {
    return null;
  }
  if (isRuleSeparator(current)) {
    return 'remove';
  }
  if (!(current instanceof NoteElement)) {
    return null;
  }
  for (
    let i = index - 1;
    i >= 0 && !elements[i].lineBreak && !elements[i].pageBreak;
    i--
  ) {
    if (isRuleSeparator(elements[i])) {
      return 'next';
    }
  }
  for (let i = index; i < elements.length; i++) {
    if (isRuleSeparator(elements[i])) {
      return null;
    }
    if (elements[i].lineBreak || elements[i].pageBreak) {
      break;
    }
  }
  return 'equals';
}

// Copy enabled legacy rules into ordinary notation. Keep the original
// embedded data intact so disabled rules and names are recoverable.
export function activeRuleElements(rules: readonly InterpretationRule[]) {
  const elements: ScoreElement[] = [];
  for (const rule of rules) {
    if (!rule.enabled || !rule.written.length || !rule.soundsLike.length) {
      continue;
    }
    const sung = rule.soundsLike.map(toPreviewNote);
    sung[sung.length - 1].lineBreak = true;
    elements.push(...rule.written.map(toPreviewNote), ruleSeparator(), ...sung);
  }
  return elements;
}

function fileSign(note: NoteElement): InterpretationSign {
  return {
    ...toInterpretationSign(note),
    marks: {
      vocalExpressionNeume: note.vocalExpressionNeume,
      vareia: note.vareia,
      koronis: note.koronis,
      stavros: note.stavros,
      ...(note.accidental && { accidental: note.accidental }),
      ...(note.secondaryAccidental && {
        secondaryAccidental: note.secondaryAccidental,
      }),
      ...(note.tertiaryAccidental && {
        tertiaryAccidental: note.tertiaryAccidental,
      }),
      ...(note.fthora && {
        fthora: note.fthora,
        chromaticFthoraNote: note.chromaticFthoraNote,
      }),
      ...(note.secondaryFthora && {
        secondaryFthora: note.secondaryFthora,
        secondaryChromaticFthoraNote: note.secondaryChromaticFthoraNote,
      }),
      ...(note.tertiaryFthora && {
        tertiaryFthora: note.tertiaryFthora,
        tertiaryChromaticFthoraNote: note.tertiaryChromaticFthoraNote,
      }),
      ...(note.ison && { ison: note.ison }),
    },
  };
}

// Only explicit breaks delimit rules. Changing page width must not change playback.
export function compileRuleset(elements: readonly ScoreElement[]) {
  const rules: InterpretationRule[] = [];
  const invalidLines: number[] = [];
  let line = 1;
  let written: InterpretationSign[] = [];
  let sung: InterpretationSign[] | null = null;
  let invalid = false;

  function finishLine() {
    if (
      invalid ||
      (sung !== null && (!written.length || !sung.length)) ||
      (written.length && sung === null)
    ) {
      invalidLines.push(line);
    } else if (sung) {
      rules.push(createInterpretationRule(String(line), written, sung));
    }
    line++;
    written = [];
    sung = null;
    invalid = false;
  }

  for (const element of elements) {
    if (element instanceof EmptyElement) {
      continue;
    }
    if (element instanceof NoteElement) {
      (sung ?? written).push(fileSign(element));
    } else if (isRuleSeparator(element)) {
      if (sung !== null) {
        invalid = true;
      } else {
        sung = [];
      }
    } else if (!(element instanceof TextBoxElement && element.inline)) {
      // Inline labels and comments do not participate in playback.
      invalid = true;
    }
    if (element.lineBreak || element.pageBreak) {
      finishLine();
    }
  }
  finishLine();
  return { rules, invalidLines };
}

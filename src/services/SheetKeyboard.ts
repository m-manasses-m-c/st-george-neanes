import { TextBoxElement } from '@/models/Element';
import { getTextBoxParagraphStyleFallbackId } from '@/models/ParagraphStyle';

import type { ruleActionAt } from './audio/Ruleset';

// Use the character produced by the active keyboard layout, including
// shifted punctuation and the numeric keypad, rather than physical key codes.
export function sheetKeyAction(
  key: string,
  rule: ReturnType<typeof ruleActionAt>,
) {
  if (rule === 'remove' && (key === 'Backspace' || key === 'Delete')) {
    return 'remove';
  }
  if (key === '=' && rule !== null) {
    return rule === 'equals' ? 'equals' : 'ignore';
  }
  if (key === 'Enter' && rule === 'next') {
    return 'next';
  }
  if (key === 'Dead' || Array.from(key).length === 1) {
    return 'text';
  }
  return null;
}

export function inlineText(text: string) {
  const element = new TextBoxElement();
  element.inline = true;
  element.paragraphStyleId = getTextBoxParagraphStyleFallbackId(true);
  // The first character is stored before the native text editor mounts.
  element.content = text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
  return element;
}

export type AnchorRecovery =
  | { status: 'unchanged' }
  | { status: 'moved'; startOffset: number; endOffset: number }
  | { status: 'unresolved'; occurrenceCount: 0 | 2 };

/**
 * Conservatively recover a stale range from its exact selected text.
 * occurrenceCount=2 means "two or more" so callers never need every match.
 */
export function recoverExactTextAnchor(
  documentText: string,
  storedRangeText: string | undefined,
  selectedText: string
): AnchorRecovery {
  if (storedRangeText === selectedText) {
    return { status: 'unchanged' };
  }

  if (selectedText.length === 0) {
    return { status: 'unresolved', occurrenceCount: 0 };
  }

  const first = documentText.indexOf(selectedText);
  if (first === -1) {
    return { status: 'unresolved', occurrenceCount: 0 };
  }

  // Advance one UTF-16 code unit so overlapping matches also count as ambiguous.
  if (documentText.indexOf(selectedText, first + 1) !== -1) {
    return { status: 'unresolved', occurrenceCount: 2 };
  }

  return {
    status: 'moved',
    startOffset: first,
    endOffset: first + selectedText.length,
  };
}

import { TextQuoteAnchor } from './model';

export type AnchorIssue = 'orphan' | 'missing' | 'ambiguous';

export interface TrackedRange {
  startOffset: number;
  endOffset: number;
  issue?: AnchorIssue;
  growAtEnd?: boolean;
}

export interface OffsetTextChange {
  rangeOffset: number;
  rangeLength: number;
  text: string;
}

export type TextQuoteRecovery =
  | { status: 'unchanged' }
  | { status: 'moved'; startOffset: number; endOffset: number }
  | { status: 'unresolved'; issue: 'missing' | 'ambiguous' };

function collapse(offset: number): TrackedRange {
  return { startOffset: offset, endOffset: offset, issue: 'orphan' };
}

/**
 * Transform one half-open UTF-16 range through a single pre-change edit.
 * Insertions at either edge stay outside; replacements beginning on an edge
 * replace anchored content. An edit that consumes the whole range from before
 * it cannot be assigned safely and becomes an orphan.
 */
export function transformTrackedRange(
  tracked: TrackedRange,
  change: OffsetTextChange,
  exactText?: string
): TrackedRange {
  const editStart = change.rangeOffset;
  const editEnd = editStart + change.rangeLength;
  const insertedLength = change.text.length;
  const delta = insertedLength - change.rangeLength;

  if (tracked.issue === 'orphan' && tracked.startOffset === tracked.endOffset) {
    const point = tracked.startOffset;
    if (
      change.rangeLength === 0
      && editStart === point
      && exactText !== undefined
      && change.text === exactText
    ) {
      return { startOffset: point, endOffset: point + insertedLength };
    }
    if (editEnd <= point) {
      return { ...tracked, startOffset: point + delta, endOffset: point + delta };
    }
    if (editStart > point) {
      return tracked;
    }
    return { ...tracked, startOffset: editStart + insertedLength, endOffset: editStart + insertedLength };
  }

  const start = tracked.startOffset;
  const end = tracked.endOffset;

  if (change.rangeLength === 0) {
    if (editStart <= start) {
      return {
        ...tracked,
        startOffset: start + insertedLength,
        endOffset: end + insertedLength,
      };
    }
    if (editStart > end) {
      return tracked;
    }
    if (editStart === end) {
      return tracked.growAtEnd
        ? { ...tracked, endOffset: end + insertedLength }
        : tracked;
    }
    return { ...tracked, endOffset: end + insertedLength, growAtEnd: true };
  }

  if (editEnd <= start) {
    return { ...tracked, startOffset: start + delta, endOffset: end + delta };
  }
  if (editStart >= end) {
    return tracked;
  }

  if (editStart === start && editEnd === end) {
    return insertedLength === 0
      ? collapse(editStart)
      : { startOffset: editStart, endOffset: editStart + insertedLength, growAtEnd: true };
  }

  if (editStart < start) {
    if (editEnd >= end) {
      return collapse(editStart + insertedLength);
    }
    return {
      ...tracked,
      startOffset: editStart + insertedLength,
      endOffset: end + delta,
    };
  }

  if (editEnd >= end) {
    const newEnd = editStart + insertedLength;
    return newEnd === start
      ? collapse(start)
      : { ...tracked, endOffset: newEnd, growAtEnd: true };
  }

  return { ...tracked, endOffset: end + delta, growAtEnd: true };
}

/** Apply a VS Code transaction whose offsets all refer to the pre-change text. */
export function transformTrackedRangeThroughChanges(
  tracked: TrackedRange,
  changes: readonly OffsetTextChange[],
  exactText?: string
): TrackedRange {
  return changes
    .map((change, index) => ({ change, index }))
    .sort((left, right) => right.change.rangeOffset - left.change.rangeOffset || left.index - right.index)
    .reduce(
      (current, item) => transformTrackedRange(current, item.change, exactText),
      tracked
    );
}

function firstCodePoints(value: string, count: number): string {
  return Array.from(value).slice(0, count).join('');
}

function lastCodePoints(value: string, count: number): string {
  return Array.from(value).slice(-count).join('');
}

export function createTextQuoteAnchor(
  documentText: string,
  startOffset: number,
  endOffset: number,
  contextLength = 32
): TextQuoteAnchor {
  return {
    version: 1,
    exact: documentText.slice(startOffset, endOffset),
    prefix: lastCodePoints(documentText.slice(0, startOffset), contextLength),
    suffix: firstCodePoints(documentText.slice(endOffset), contextLength),
  };
}

function findOccurrences(documentText: string, exact: string): number[] {
  if (exact.length === 0) {
    return [];
  }
  const matches: number[] = [];
  let offset = documentText.indexOf(exact);
  while (offset !== -1) {
    matches.push(offset);
    offset = documentText.indexOf(exact, offset + 1);
  }
  return matches;
}

function contextMatches(documentText: string, startOffset: number, anchor: TextQuoteAnchor): boolean {
  const before = documentText.slice(0, startOffset);
  const after = documentText.slice(startOffset + anchor.exact.length);
  return before.endsWith(anchor.prefix) && after.startsWith(anchor.suffix);
}

function validStoredText(
  documentText: string,
  storedRange: { startOffset: number; endOffset: number } | undefined
): string | undefined {
  if (
    !storedRange
    || storedRange.startOffset < 0
    || storedRange.endOffset < storedRange.startOffset
    || storedRange.endOffset > documentText.length
  ) {
    return undefined;
  }
  return documentText.slice(storedRange.startOffset, storedRange.endOffset);
}

/** Recover by exact quote, using context only to disambiguate duplicate quotes. */
export function recoverTextQuoteAnchor(
  documentText: string,
  storedRange: { startOffset: number; endOffset: number } | undefined,
  selectedText: string,
  anchor?: TextQuoteAnchor
): TextQuoteRecovery {
  const storedText = validStoredText(documentText, storedRange);
  if (storedText !== undefined && (storedText === anchor?.exact || storedText === selectedText)) {
    return { status: 'unchanged' };
  }

  const quotes = anchor && anchor.exact !== selectedText
    ? [{ exact: anchor.exact, anchor }, { exact: selectedText, anchor: undefined }]
    : [{ exact: anchor?.exact ?? selectedText, anchor }];
  let sawAmbiguity = false;

  for (const quote of quotes) {
    const matches = findOccurrences(documentText, quote.exact);
    if (matches.length === 1) {
      return {
        status: 'moved',
        startOffset: matches[0],
        endOffset: matches[0] + quote.exact.length,
      };
    }
    if (matches.length > 1) {
      if (quote.anchor) {
        const contextual = matches.filter(offset => contextMatches(documentText, offset, quote.anchor!));
        if (contextual.length === 1) {
          return {
            status: 'moved',
            startOffset: contextual[0],
            endOffset: contextual[0] + quote.exact.length,
          };
        }
      }
      sawAmbiguity = true;
    }
  }

  return { status: 'unresolved', issue: sawAmbiguity ? 'ambiguous' : 'missing' };
}

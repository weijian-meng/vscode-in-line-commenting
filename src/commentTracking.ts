import { AnchorIssue, createTextQuoteAnchor, TrackedRange } from './anchorTracking';
import { InlineComment } from './model';

export interface LineCharacter {
  line: number;
  character: number;
}

export type TrackedCommentView = InlineComment & { anchorIssue?: AnchorIssue };

export function displayTrackedComment(
  comment: InlineComment,
  tracked: TrackedRange,
  positionAt: (offset: number) => LineCharacter
): TrackedCommentView {
  const start = positionAt(tracked.startOffset);
  const end = positionAt(tracked.endOffset);
  return {
    ...comment,
    startLine: start.line,
    startChar: start.character,
    endLine: end.line,
    endChar: end.character,
    anchorIssue: tracked.issue,
  };
}

export function materializeTrackedComment(
  comment: InlineComment,
  tracked: TrackedRange,
  documentText: string,
  positionAt: (offset: number) => LineCharacter
): InlineComment {
  if (tracked.issue === 'missing' || tracked.issue === 'ambiguous') {
    return comment;
  }
  const start = positionAt(tracked.startOffset);
  const end = positionAt(tracked.endOffset);
  const positioned = {
    ...comment,
    startLine: start.line,
    startChar: start.character,
    endLine: end.line,
    endChar: end.character,
  };
  if (tracked.issue === 'orphan') {
    return positioned;
  }
  const anchor = createTextQuoteAnchor(documentText, tracked.startOffset, tracked.endOffset);
  return { ...positioned, selectedText: anchor.exact, anchor };
}

export interface ReattachmentTarget {
  filePath: string;
  startLine: number;
  startChar: number;
  endLine: number;
  endChar: number;
  startOffset: number;
  endOffset: number;
  documentText: string;
}

export function reattachInlineComment(
  comment: InlineComment,
  target: ReattachmentTarget
): InlineComment {
  const anchor = createTextQuoteAnchor(target.documentText, target.startOffset, target.endOffset);
  return {
    ...comment,
    filePath: target.filePath,
    startLine: target.startLine,
    startChar: target.startChar,
    endLine: target.endLine,
    endChar: target.endChar,
    selectedText: anchor.exact,
    anchor,
  };
}

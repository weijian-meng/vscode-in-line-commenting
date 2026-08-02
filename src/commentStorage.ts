import { InlineComment } from './model';

export interface CommentsParseResult {
  comments?: InlineComment[];
  content: string;
  error?: string;
}
function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isTextQuoteAnchor(value: unknown): boolean {
  if (value === undefined) {
    return true;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return candidate.version === 1
    && typeof candidate.exact === 'string'
    && typeof candidate.prefix === 'string'
    && typeof candidate.suffix === 'string';
}

export function parseCommentsContent(content: string): CommentsParseResult {
  try {
    const raw = JSON.parse(content) as unknown;
    if (!Array.isArray(raw)) {
      return { content, error: 'The comments file must contain a JSON array.' };
    }

    const comments: InlineComment[] = [];
    for (let index = 0; index < raw.length; index += 1) {
      const value = raw[index];
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return { content, error: `Comment ${index + 1} is not an object.` };
      }
      const candidate = value as Record<string, unknown>;
      const valid = typeof candidate.id === 'string'
        && typeof candidate.filePath === 'string'
        && isNonNegativeInteger(candidate.startLine)
        && isNonNegativeInteger(candidate.startChar)
        && isNonNegativeInteger(candidate.endLine)
        && isNonNegativeInteger(candidate.endChar)
        && typeof candidate.selectedText === 'string'
        && typeof candidate.text === 'string'
        && typeof candidate.timestamp === 'string'
        && (candidate.resolved === undefined || typeof candidate.resolved === 'boolean')
        && (candidate.editedAt === undefined || typeof candidate.editedAt === 'string')
        && isTextQuoteAnchor(candidate.anchor);
      if (!valid) {
        return { content, error: `Comment ${index + 1} is missing a required field or has an invalid field type.` };
      }
      comments.push({
        ...candidate,
        resolved: candidate.resolved ?? false,
      } as unknown as InlineComment);
    }
    return { comments, content };
  } catch (error) {
    return {
      content,
      error: error instanceof Error ? error.message : 'The comments file is not valid JSON.',
    };
  }
}

import * as path from 'path';
import { InlineComment } from './model';

export type SourceReader = (absolutePath: string) => string | undefined;

export interface LatexEntryResolution {
  entryFile?: string;
  candidates?: string[];
  fallbackReason?: string;
}

interface IncludeEvent {
  offset: number;
  target: string;
}

function normalizedAbsolute(filePath: string): string {
  return path.normalize(path.resolve(filePath));
}

function absoluteCommentPath(comment: InlineComment, workspaceRoot: string): string {
  return normalizedAbsolute(
    path.isAbsolute(comment.filePath)
      ? comment.filePath
      : path.join(workspaceRoot, comment.filePath)
  );
}

/** Replace TeX comments with spaces while retaining source offsets and newlines. */
export function maskLatexComments(source: string): string {
  return source
    .split(/(\r?\n)/)
    .map(part => {
      if (part === '\n' || part === '\r\n') {
        return part;
      }

      for (let index = 0; index < part.length; index += 1) {
        if (part[index] !== '%') {
          continue;
        }

        let backslashes = 0;
        for (let cursor = index - 1; cursor >= 0 && part[cursor] === '\\'; cursor -= 1) {
          backslashes += 1;
        }
        if (backslashes % 2 === 0) {
          return part.slice(0, index) + ' '.repeat(part.length - index);
        }
      }
      return part;
    })
    .join('');
}

function extractIncludeEvents(source: string): IncludeEvent[] {
  const visibleSource = maskLatexComments(source);
  const events: IncludeEvent[] = [];
  const includePattern = /\\(?:input|include)\s*\{([^{}\r\n]+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = includePattern.exec(visibleSource)) !== null) {
    const target = match[1].trim();
    if (target.length > 0) {
      events.push({ offset: match.index, target });
    }
  }
  return events;
}

function hasDocumentClass(source: string): boolean {
  return /\\documentclass(?:\s*\[[^\]\r\n]*\])?\s*\{/.test(maskLatexComments(source));
}

export function resolveLatexEntryFile(
  workspaceRoot: string,
  configuredEntry: string,
  texFiles: readonly string[],
  readSource: SourceReader
): LatexEntryResolution {
  if (configuredEntry.trim().length > 0) {
    const entryFile = normalizedAbsolute(path.join(workspaceRoot, configuredEntry.trim()));
    if (readSource(entryFile) !== undefined) {
      return { entryFile };
    }
    return {
      fallbackReason: `Configured LaTeX entry file “${configuredEntry.trim()}” was not found; using file-path order.`,
    };
  }

  const candidates = texFiles
    .map(normalizedAbsolute)
    .filter(filePath => {
      const source = readSource(filePath);
      return source !== undefined && hasDocumentClass(source);
    });

  if (candidates.length === 1) {
    return { entryFile: candidates[0] };
  }
  if (candidates.length === 0) {
    return {
      fallbackReason: 'No unique LaTeX entry file was found; using file-path order.',
    };
  }
  return {
    candidates: candidates.sort((a, b) => a.localeCompare(b)),
    fallbackReason: 'Multiple LaTeX files contain \\documentclass; choose an entry file to use text order.',
  };
}

function comparePosition(a: InlineComment, b: InlineComment): number {
  return a.startLine - b.startLine
    || a.startChar - b.startChar
    || a.id.localeCompare(b.id);
}

export function sortCommentsByTextPosition(comments: readonly InlineComment[]): InlineComment[] {
  return [...comments].sort(comparePosition);
}

export function sortCommentsByFilePath(comments: readonly InlineComment[]): InlineComment[] {
  return [...comments].sort(
    (a, b) => a.filePath.localeCompare(b.filePath) || comparePosition(a, b)
  );
}

export function sortCommentsByCreated(comments: readonly InlineComment[]): InlineComment[] {
  return [...comments].sort(
    (a, b) => a.timestamp.localeCompare(b.timestamp) || a.id.localeCompare(b.id)
  );
}

function positionOffset(source: string, line: number, character: number): number {
  let offset = 0;
  let currentLine = 0;
  while (currentLine < line && offset < source.length) {
    const newline = source.indexOf('\n', offset);
    if (newline === -1) {
      return source.length;
    }
    offset = newline + 1;
    currentLine += 1;
  }
  return Math.min(offset + character, source.length);
}

function withTexExtension(filePath: string): string {
  return path.extname(filePath).length === 0 ? `${filePath}.tex` : filePath;
}

function resolveIncludePath(
  includingFile: string,
  target: string,
  workspaceRoot: string,
  readSource: SourceReader
): string {
  const relativeToIncludingFile = normalizedAbsolute(
    withTexExtension(path.resolve(path.dirname(includingFile), target))
  );
  if (readSource(relativeToIncludingFile) !== undefined) {
    return relativeToIncludingFile;
  }

  // Some projects write nested includes relative to the entry-file/workspace
  // directory because that is the TeX build working directory. Keep local
  // resolution first, then support that common root-relative convention.
  const relativeToWorkspace = normalizedAbsolute(
    withTexExtension(path.resolve(workspaceRoot, target))
  );
  if (readSource(relativeToWorkspace) !== undefined) {
    return relativeToWorkspace;
  }

  // Preserve the original local interpretation when neither candidate exists.
  return relativeToIncludingFile;
}

/**
 * Order comments at the point each include is encountered. This can interleave
 * comments from an entry file around comments in an included child file.
 */
export function sortCommentsByLatexTextOrder(
  comments: readonly InlineComment[],
  workspaceRoot: string,
  entryFile: string,
  readSource: SourceReader
): InlineComment[] {
  const commentsByFile = new Map<string, InlineComment[]>();
  for (const comment of comments) {
    const absolutePath = absoluteCommentPath(comment, workspaceRoot);
    const fileComments = commentsByFile.get(absolutePath) ?? [];
    fileComments.push(comment);
    commentsByFile.set(absolutePath, fileComments);
  }
  for (const fileComments of commentsByFile.values()) {
    fileComments.sort(comparePosition);
  }

  const visited = new Set<string>();
  const ordered: InlineComment[] = [];

  const visit = (filePath: string): void => {
    const normalizedPath = normalizedAbsolute(filePath);
    if (visited.has(normalizedPath)) {
      return;
    }
    visited.add(normalizedPath);

    const fileComments = commentsByFile.get(normalizedPath) ?? [];
    const source = readSource(normalizedPath);
    if (source === undefined) {
      ordered.push(...fileComments);
      return;
    }

    let commentIndex = 0;
    for (const include of extractIncludeEvents(source)) {
      while (
        commentIndex < fileComments.length
        && positionOffset(
          source,
          fileComments[commentIndex].startLine,
          fileComments[commentIndex].startChar
        ) < include.offset
      ) {
        ordered.push(fileComments[commentIndex]);
        commentIndex += 1;
      }
      visit(resolveIncludePath(normalizedPath, include.target, workspaceRoot, readSource));
    }
    ordered.push(...fileComments.slice(commentIndex));
  };

  visit(entryFile);

  const unreachableFiles = [...commentsByFile.keys()]
    .filter(filePath => !visited.has(filePath))
    .sort((a, b) => a.localeCompare(b));
  for (const filePath of unreachableFiles) {
    ordered.push(...(commentsByFile.get(filePath) ?? []));
  }

  return ordered;
}

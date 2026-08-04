import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import { test } from 'node:test';
import {
  maskLatexComments,
  resolveLatexEntryFile,
  sortCommentsByCreated,
  sortCommentsByFilePath,
  sortCommentsByLatexTextOrder,
  sortCommentsByTextPosition,
} from '../latexOrder';
import { InlineComment } from '../model';

const root = path.resolve('/fixture');

function comment(id: string, filePath: string, startLine: number): InlineComment {
  return {
    id,
    filePath,
    startLine,
    startChar: 0,
    endLine: startLine,
    endChar: 1,
    selectedText: id,
    text: id,
    timestamp: `2026-01-01T00:00:0${startLine}.000Z`,
    resolved: false,
  };
}

function reader(files: Record<string, string>): (filePath: string) => string | undefined {
  const normalized = new Map(
    Object.entries(files).map(([filePath, source]) => [path.normalize(path.resolve(filePath)), source])
  );
  return filePath => normalized.get(path.normalize(path.resolve(filePath)));
}

test('masks unescaped TeX comments but retains escaped percent signs and offsets', () => {
  const source = 'kept \\% value % \\input{ignored}\n\\input{kept}';
  const masked = maskLatexComments(source);
  assert.equal(masked.length, source.length);
  assert.match(masked, /kept \\% value/);
  assert.doesNotMatch(masked, /ignored/);
  assert.match(masked, /\\input\{kept\}/);
});

test('resolves configured, unique, missing, and ambiguous entry files', () => {
  const main = path.join(root, 'main.tex');
  const other = path.join(root, 'other.tex');
  const readOne = reader({
    [main]: '\\documentclass{article}',
    [other]: '% \\documentclass{book}',
  });

  assert.deepEqual(resolveLatexEntryFile(root, 'main.tex', [main, other], readOne), { entryFile: main });
  assert.deepEqual(resolveLatexEntryFile(root, '', [main, other], readOne), { entryFile: main });
  assert.match(
    resolveLatexEntryFile(root, 'missing.tex', [main], readOne).fallbackReason ?? '',
    /not found/
  );

  const readTwo = reader({
    [main]: '\\documentclass{article}',
    [other]: '\\documentclass{book}',
  });
  const ambiguous = resolveLatexEntryFile(root, '', [other, main], readTwo);
  assert.deepEqual(ambiguous.candidates, [main, other]);
  assert.match(ambiguous.fallbackReason ?? '', /choose an entry file/);
});

test('a selected main.tex supplies text order when a generated standalone document also exists', () => {
  const main = path.join(root, 'main.tex');
  const generated = path.join(root, 'manuscript.generated.tex');
  const introduction = path.join(root, 'sections', 'introduction.tex');
  const diachronic = path.join(root, 'sections', 'diachronic.tex');
  const diagram = path.join(root, 'figures', 'diachrony_diagram.tex');
  const files = reader({
    [main]: [
      '\\documentclass{article}',
      '\\input{sections/introduction.tex}',
      '\\input{sections/diachronic.tex}',
    ].join('\n'),
    [generated]: '\\documentclass{article}',
    [introduction]: 'introduction',
    [diachronic]: '\\input{figures/diachrony_diagram.tex}',
    [diagram]: 'diagram',
  });
  const ambiguous = resolveLatexEntryFile(root, '', [generated, main], files);
  const entry = resolveLatexEntryFile(root, 'main.tex', [generated, main], files);

  assert.deepEqual(ambiguous.candidates, [main, generated]);
  assert.equal(entry.entryFile, main);
  assert.deepEqual(
    sortCommentsByLatexTextOrder([
      comment('diagram', 'figures/diachrony_diagram.tex', 0),
      comment('diachronic', 'sections/diachronic.tex', 1),
      comment('introduction', 'sections/introduction.tex', 0),
    ], root, entry.entryFile!, files).map(item => item.id),
    ['introduction', 'diagram', 'diachronic']
  );
});

test('orders comments depth-first at include points and ignores commented includes', () => {
  const main = path.join(root, 'main.tex');
  const a = path.join(root, 'a.tex');
  const b = path.join(root, 'b.tex');
  const files = reader({
    [main]: 'main before\n% \\input{ignored}\n\\input{a}\nmain after',
    [a]: 'a before\n\\include{b}\na after',
    [b]: 'b only',
  });
  const comments = [
    comment('main-after', 'main.tex', 3),
    comment('b', 'b.tex', 0),
    comment('a-after', 'a.tex', 2),
    comment('main-before', 'main.tex', 0),
    comment('a-before', 'a.tex', 0),
  ];

  assert.deepEqual(
    sortCommentsByLatexTextOrder(comments, root, main, files).map(item => item.id),
    ['main-before', 'a-before', 'b', 'a-after', 'main-after']
  );
});

test('falls back to workspace-root paths for nested project-root includes', () => {
  const main = path.join(root, 'main.tex');
  const introduction = path.join(root, 'sections', 'introduction.tex');
  const theory = path.join(root, 'sections', 'intro-theory.tex');
  const files = reader({
    [main]: '\\input{sections/introduction}',
    [introduction]: 'intro before\n\\input{sections/intro-theory}\nintro after',
    [theory]: 'theory',
  });
  const comments = [
    comment('intro-after', 'sections/introduction.tex', 2),
    comment('theory', 'sections/intro-theory.tex', 0),
    comment('intro-before', 'sections/introduction.tex', 0),
  ];

  assert.deepEqual(
    sortCommentsByLatexTextOrder(comments, root, main, files).map(item => item.id),
    ['intro-before', 'theory', 'intro-after']
  );
});

test('prefers a path relative to the including file when both candidates exist', () => {
  const main = path.join(root, 'main.tex');
  const section = path.join(root, 'sections', 'section.tex');
  const localShared = path.join(root, 'sections', 'shared.tex');
  const rootShared = path.join(root, 'shared.tex');
  const files = reader({
    [main]: '\\input{sections/section}',
    [section]: '\\input{shared}',
    [localShared]: 'local',
    [rootShared]: 'root',
  });
  const comments = [
    comment('root-shared', 'shared.tex', 0),
    comment('local-shared', 'sections/shared.tex', 0),
  ];

  assert.deepEqual(
    sortCommentsByLatexTextOrder(comments, root, main, files).map(item => item.id),
    ['local-shared', 'root-shared']
  );
});

test('visits cycles once and appends unreachable files in file-path order', () => {
  const main = path.join(root, 'main.tex');
  const a = path.join(root, 'a.tex');
  const files = reader({
    [main]: '\\input{a}',
    [a]: '\\input{main}',
    [path.join(root, 'z.tex')]: 'z',
    [path.join(root, 'c.tex')]: 'c',
  });
  const comments = [
    comment('z', 'z.tex', 0),
    comment('main', 'main.tex', 1),
    comment('c', 'c.tex', 0),
    comment('a', 'a.tex', 1),
  ];

  assert.deepEqual(
    sortCommentsByLatexTextOrder(comments, root, main, files).map(item => item.id),
    ['a', 'main', 'c', 'z']
  );
});

test('file-path and creation sorts use deterministic tie-breakers', () => {
  const earlierB = { ...comment('b-id', 'b.tex', 0), timestamp: '2026-01-01T00:00:00.000Z' };
  const earlierA = { ...comment('a-id', 'b.tex', 0), timestamp: '2026-01-01T00:00:00.000Z' };
  const later = { ...comment('later', 'a.tex', 4), timestamp: '2026-01-02T00:00:00.000Z' };

  assert.deepEqual(
    sortCommentsByFilePath([earlierB, earlierA, later]).map(item => item.id),
    ['later', 'a-id', 'b-id']
  );
  assert.deepEqual(
    sortCommentsByCreated([later, earlierB, earlierA]).map(item => item.id),
    ['a-id', 'b-id', 'later']
  );
  assert.deepEqual(
    sortCommentsByTextPosition([earlierB, later, earlierA]).map(item => item.id),
    ['a-id', 'b-id', 'later']
  );
});

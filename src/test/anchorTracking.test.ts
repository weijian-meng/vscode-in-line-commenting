import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createTextQuoteAnchor,
  recoverTextQuoteAnchor,
  transformTrackedRange,
  transformTrackedRangeThroughChanges,
} from '../anchorTracking';

const range = { startOffset: 10, endOffset: 20 };

test('tracks insertions before, at, inside, and after range boundaries', () => {
  assert.deepEqual(
    transformTrackedRange(range, { rangeOffset: 5, rangeLength: 0, text: 'abc' }),
    { startOffset: 13, endOffset: 23 }
  );
  assert.deepEqual(
    transformTrackedRange(range, { rangeOffset: 10, rangeLength: 0, text: 'abc' }),
    { startOffset: 13, endOffset: 23 }
  );
  assert.deepEqual(
    transformTrackedRange(range, { rangeOffset: 15, rangeLength: 0, text: 'abc' }),
    { startOffset: 10, endOffset: 23, growAtEnd: true }
  );
  assert.deepEqual(
    transformTrackedRange(range, { rangeOffset: 20, rangeLength: 0, text: 'abc' }),
    range
  );
});

test('tracks replacements inside and across either boundary', () => {
  assert.deepEqual(
    transformTrackedRange(range, { rangeOffset: 12, rangeLength: 3, text: 'x' }),
    { startOffset: 10, endOffset: 18, growAtEnd: true }
  );
  assert.deepEqual(
    transformTrackedRange(range, { rangeOffset: 7, rangeLength: 5, text: 'x' }),
    { startOffset: 8, endOffset: 16 }
  );
  assert.deepEqual(
    transformTrackedRange(range, { rangeOffset: 17, rangeLength: 5, text: 'xy' }),
    { startOffset: 10, endOffset: 19, growAtEnd: true }
  );
  assert.deepEqual(
    transformTrackedRange(range, { rangeOffset: 10, rangeLength: 10, text: 'replacement' }),
    { startOffset: 10, endOffset: 21, growAtEnd: true }
  );
});

test('whole deletion or an outside replacement produces an orphan', () => {
  assert.deepEqual(
    transformTrackedRange(range, { rangeOffset: 10, rangeLength: 10, text: '' }),
    { startOffset: 10, endOffset: 10, issue: 'orphan' }
  );
  assert.deepEqual(
    transformTrackedRange(range, { rangeOffset: 5, rangeLength: 20, text: 'x' }),
    { startOffset: 6, endOffset: 6, issue: 'orphan' }
  );
});

test('undo-style exact insertion restores an orphan and redo deletes it again', () => {
  const orphan = transformTrackedRange(
    { startOffset: 3, endOffset: 9 },
    { rangeOffset: 3, rangeLength: 6, text: '' },
    'target'
  );
  const restored = transformTrackedRange(
    orphan,
    { rangeOffset: 3, rangeLength: 0, text: 'target' },
    'target'
  );
  assert.deepEqual(restored, { startOffset: 3, endOffset: 9 });
  assert.deepEqual(
    transformTrackedRange(restored, { rangeOffset: 3, rangeLength: 6, text: '' }, 'target'),
    orphan
  );
});

test('applies multi-change transactions in descending pre-change offset order', () => {
  assert.deepEqual(
    transformTrackedRangeThroughChanges(range, [
      { rangeOffset: 2, rangeLength: 0, text: 'aa' },
      { rangeOffset: 15, rangeLength: 2, text: 'z' },
    ]),
    { startOffset: 12, endOffset: 21, growAtEnd: true }
  );
});

test('continues a character-by-character replacement at the edited end until save resets affinity', () => {
  const first = transformTrackedRange(
    { startOffset: 5, endOffset: 11 },
    { rangeOffset: 5, rangeLength: 6, text: 'c' }
  );
  const second = transformTrackedRange(first, { rangeOffset: 6, rangeLength: 0, text: 'h' });
  const rest = transformTrackedRange(second, { rangeOffset: 7, rangeLength: 0, text: 'anged' });
  assert.deepEqual(rest, { startOffset: 5, endOffset: 12, growAtEnd: true });

  assert.deepEqual(
    transformTrackedRange(
      { startOffset: rest.startOffset, endOffset: rest.endOffset },
      { rangeOffset: rest.endOffset, rangeLength: 0, text: ' outside' }
    ),
    { startOffset: 5, endOffset: 12 }
  );
});

test('uses JavaScript UTF-16 lengths for offset transformations', () => {
  assert.deepEqual(
    transformTrackedRange(
      { startOffset: 4, endOffset: 8 },
      { rangeOffset: 4, rangeLength: 0, text: '🙂' }
    ),
    { startOffset: 6, endOffset: 10 }
  );
});

test('creates exact text quotes with code-point-safe bounded context', () => {
  const anchor = createTextQuoteAnchor('🙂🙂before target after🙂🙂', 11, 17, 3);
  assert.deepEqual(anchor, {
    version: 1,
    exact: 'target',
    prefix: 're ',
    suffix: ' af',
  });
});

test('recovers stored, unique, contextual, missing, and ambiguous quotes', () => {
  const text = 'left first target right\nother first target end';
  const contextual = createTextQuoteAnchor(text, 11, 17, 6);

  assert.deepEqual(
    recoverTextQuoteAnchor(text, { startOffset: 11, endOffset: 17 }, 'target', contextual),
    { status: 'unchanged' }
  );
  assert.deepEqual(
    recoverTextQuoteAnchor('before unique after', undefined, 'unique'),
    { status: 'moved', startOffset: 7, endOffset: 13 }
  );
  assert.deepEqual(
    recoverTextQuoteAnchor(text, undefined, 'target', contextual),
    { status: 'moved', startOffset: 11, endOffset: 17 }
  );
  assert.deepEqual(
    recoverTextQuoteAnchor('nothing here', undefined, 'target'),
    { status: 'unresolved', issue: 'missing' }
  );
  assert.deepEqual(
    recoverTextQuoteAnchor('target and target', undefined, 'target'),
    { status: 'unresolved', issue: 'ambiguous' }
  );
});

test('accepts externally refreshed selectedText when optional anchor metadata is stale', () => {
  assert.deepEqual(
    recoverTextQuoteAnchor(
      'new exact text',
      undefined,
      'exact',
      { version: 1, exact: 'old', prefix: '', suffix: '' }
    ),
    { status: 'moved', startOffset: 4, endOffset: 9 }
  );
});

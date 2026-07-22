import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { recoverExactTextAnchor } from '../anchorRecovery';

test('leaves a matching stored range unchanged', () => {
  assert.deepEqual(
    recoverExactTextAnchor('before target after', 'target', 'target'),
    { status: 'unchanged' }
  );
});
test('moves to one exact occurrence using UTF-16 offsets', () => {
  assert.deepEqual(
    recoverExactTextAnchor('🙂 before target after', 'before', 'target'),
    { status: 'moved', startOffset: 10, endOffset: 16 }
  );
});

test('does not guess when exact text is absent', () => {
  assert.deepEqual(
    recoverExactTextAnchor('rewritten text', 'old text', 'selected text'),
    { status: 'unresolved', occurrenceCount: 0 }
  );
});

test('does not guess between duplicate or overlapping occurrences', () => {
  assert.deepEqual(
    recoverExactTextAnchor('target and target', 'stale', 'target'),
    { status: 'unresolved', occurrenceCount: 2 }
  );
  assert.deepEqual(
    recoverExactTextAnchor('aaa', 'stale', 'aa'),
    { status: 'unresolved', occurrenceCount: 2 }
  );
});

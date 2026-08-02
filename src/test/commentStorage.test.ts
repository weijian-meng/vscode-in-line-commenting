import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCommentsContent } from '../commentStorage';

const validComment = {
  id: 'comment-1',
  filePath: 'main.tex',
  startLine: 2,
  startChar: 3,
  endLine: 2,
  endChar: 9,
  selectedText: 'target',
  text: 'Revise this',
  timestamp: '2026-01-01T00:00:00.000Z',
};

test('loads the unchanged required schema and defaults legacy resolved state', () => {
  const result = parseCommentsContent(JSON.stringify([validComment]));
  assert.equal(result.error, undefined);
  assert.equal(result.comments?.[0].resolved, false);
});
test('retains unknown optional metadata for a later ordinary save', () => {
  const result = parseCommentsContent(JSON.stringify([{ ...validComment, externalMetadata: 'kept' }]));
  assert.equal(
    (result.comments?.[0] as unknown as Record<string, unknown>).externalMetadata,
    'kept'
  );
});

test('loads valid optional text quote anchors and rejects malformed ones', () => {
  const anchor = { version: 1, exact: 'target', prefix: 'before ', suffix: ' after' };
  const result = parseCommentsContent(JSON.stringify([{ ...validComment, anchor }]));
  assert.deepEqual(result.comments?.[0].anchor, anchor);

  const malformed = parseCommentsContent(JSON.stringify([
    { ...validComment, anchor: { version: 2, exact: 'target', prefix: '', suffix: '' } },
  ]));
  assert.equal(malformed.comments, undefined);
  assert.match(malformed.error ?? '', /Comment 1/);
});

test('rejects malformed JSON and invalid entries without returning partial comments', () => {
  assert.equal(parseCommentsContent('{').comments, undefined);
  const mixed = parseCommentsContent(JSON.stringify([validComment, { id: 'incomplete' }]));
  assert.equal(mixed.comments, undefined);
  assert.match(mixed.error ?? '', /Comment 2/);
});

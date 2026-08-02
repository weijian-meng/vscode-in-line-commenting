import * as assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  displayTrackedComment,
  materializeTrackedComment,
  reattachInlineComment,
} from '../commentTracking';
import { InlineComment } from '../model';

const comment: InlineComment & { externalMetadata: string } = {
  id: 'stable-id',
  filePath: 'old.tex',
  startLine: 0,
  startChar: 1,
  endLine: 0,
  endChar: 4,
  selectedText: 'old',
  text: 'Keep this body',
  timestamp: '2026-01-01T00:00:00.000Z',
  editedAt: '2026-01-02T00:00:00.000Z',
  resolved: true,
  externalMetadata: 'preserved',
};

const positionAt = (offset: number) => ({ line: 0, character: offset });

test('dirty tracked display overlays coordinates without mutating persisted data', () => {
  const displayed = displayTrackedComment(
    comment,
    { startOffset: 5, endOffset: 8 },
    positionAt
  );
  assert.equal(displayed.startChar, 5);
  assert.equal(displayed.endChar, 8);
  assert.equal(comment.startChar, 1);
  assert.equal(comment.endChar, 4);
});

test('save materialization updates current quote/context and preserves metadata', () => {
  const materialized = materializeTrackedComment(
    comment,
    { startOffset: 7, endOffset: 13 },
    'before target after',
    positionAt
  );
  assert.equal(materialized.selectedText, 'target');
  assert.equal(materialized.anchor?.exact, 'target');
  assert.equal(materialized.id, comment.id);
  assert.equal(materialized.text, comment.text);
  assert.equal(materialized.timestamp, comment.timestamp);
  assert.equal(materialized.editedAt, comment.editedAt);
  assert.equal(materialized.resolved, true);
  assert.equal((materialized as typeof comment).externalMetadata, 'preserved');
});

test('orphan materialization persists only its collapsed position and old quote', () => {
  const materialized = materializeTrackedComment(
    comment,
    { startOffset: 5, endOffset: 5, issue: 'orphan' },
    'text without old quote',
    positionAt
  );
  assert.equal(materialized.startChar, 5);
  assert.equal(materialized.endChar, 5);
  assert.equal(materialized.selectedText, 'old');
  assert.equal(materialized.anchor, undefined);
});

test('reattachment may change files while retaining identity and comment metadata', () => {
  const updated = reattachInlineComment(comment, {
    filePath: 'new.tex',
    startLine: 2,
    startChar: 3,
    endLine: 2,
    endChar: 9,
    startOffset: 7,
    endOffset: 13,
    documentText: 'before target after',
  });
  assert.equal(updated.filePath, 'new.tex');
  assert.equal(updated.selectedText, 'target');
  assert.equal(updated.id, comment.id);
  assert.equal(updated.text, comment.text);
  assert.equal(updated.timestamp, comment.timestamp);
  assert.equal(updated.editedAt, comment.editedAt);
  assert.equal(updated.resolved, true);
  assert.equal((updated as typeof comment).externalMetadata, 'preserved');
});

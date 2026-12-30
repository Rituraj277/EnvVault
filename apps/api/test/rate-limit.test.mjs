import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FixedWindowLimiter } from '../src/common/rate-limit.ts';

test('limits attempts and resets after the window expires', () => {
  const limit = new FixedWindowLimiter();
  assert.equal(limit.allow('a', 2, 100, 0), true);
  assert.equal(limit.allow('a', 2, 100, 10), true);
  assert.equal(limit.allow('a', 2, 100, 99), false);
  assert.equal(limit.allow('a', 2, 100, 100), true);
});
test('keeps independent counters and refuses to evict active windows', () => {
  const limit = new FixedWindowLimiter(2);
  assert.equal(limit.allow('a', 1, 100, 0), true);
  assert.equal(limit.allow('b', 1, 100, 0), true);
  assert.equal(limit.allow('c', 1, 100, 50), false);
  assert.equal(limit.allow('a', 1, 100, 50), false);
  assert.equal(limit.allow('c', 1, 100, 100), true);
});

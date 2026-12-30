import { test } from 'node:test';
import assert from 'node:assert/strict';
import { environmentWriteAllowed, isExpired, parseExpiry, revisionMatches } from '../src/common/lifecycle.ts';

test('protected environments allow only owner writes', () => {
  for (const protectedEnv of [true,false]) {
    assert.equal(environmentWriteAllowed('OWNER',protectedEnv),true);
    assert.equal(environmentWriteAllowed('EDITOR',protectedEnv),!protectedEnv);
    assert.equal(environmentWriteAllowed('READER',protectedEnv),false);
    assert.equal(environmentWriteAllowed('UNKNOWN',protectedEnv),false);
  }
});
test('expiry fails closed at the exact boundary and preserves legacy null', () => {
  const now = new Date('2026-12-05T12:00:00.000Z');
  assert.equal(isExpired(null,now),false);
  assert.equal(isExpired(new Date(now.getTime()+1),now),false);
  assert.equal(isExpired(now,now),true);
  assert.equal(isExpired(new Date(now.getTime()-1),now),true);
});
test('expiry accepts canonical UTC only and rejects invalid calendar dates', () => {
  assert.equal(parseExpiry(null),null);
  assert.equal(parseExpiry('2028-02-29T01:02:03.004Z').toISOString(),'2028-02-29T01:02:03.004Z');
  for (const input of [undefined,1,'2027-02-29T01:02:03.004Z','2026-12-05','2026-12-05T12:00:00+05:30','2026-12-05T24:00:00.000Z','1969-12-31T23:59:59.999Z','']) assert.throws(()=>parseExpiry(input));
});
test('optimistic revision preconditions reject stale writes and retain old clients', () => {
  assert.equal(revisionMatches(3),true);
  assert.equal(revisionMatches(3,3),true);
  assert.equal(revisionMatches(3,2),false);
  assert.equal(revisionMatches(3,4),false);
});

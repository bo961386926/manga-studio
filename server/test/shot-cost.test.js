import test from 'node:test';
import assert from 'node:assert/strict';
import { getJobCost } from '../repositories/shot-cost.js';
test('job billing queries are scoped to owner and use ledger net amount', async () => {
  const client = {query: async (sql, args) => {
    assert.deepEqual(args, ['owner', 'job']);
    assert.match(sql, /j.user_id = \$1/);
    assert.match(sql, /l.user_id = j.user_id/);
    assert.match(sql, /SUM/);
    return {rows:[{charged:30, refunded:30, net:0}]};
  }};
  assert.deepEqual(await getJobCost(client, 'owner', 'job'), {charged:30, refunded:30, net:0});
});
test('missing or another owner job returns null instead of zero', async () => {
  assert.equal(await getJobCost({query:async () => ({rows:[]})}, 'other', 'job'), null);
});

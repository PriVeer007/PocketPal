import test from 'node:test';
import assert from 'node:assert/strict';
import { sortActivityRecords } from './activity-sort.mjs';

const records = [
  { key: 'expense-small', amountMinor: -1200, occurredAt: '2026-01-02T10:00:00.000Z', category: 'Food' },
  { key: 'income-large', amountMinor: 9000, occurredAt: '2026-01-01T10:00:00.000Z', category: 'Income' },
  { key: 'expense-large', amountMinor: -9000, occurredAt: '2026-01-03T10:00:00.000Z', category: 'Transport' },
  { key: 'income-small', amountMinor: 1200, occurredAt: '2026-01-02T12:00:00.000Z', category: 'Income' },
];

test('activity sorting handles date order, absolute amounts, and deterministic ties', () => {
  assert.deepEqual(sortActivityRecords(records).map((item) => item.key), [
    'expense-large', 'income-small', 'expense-small', 'income-large',
  ]);
  assert.deepEqual(sortActivityRecords(records, 'oldest').map((item) => item.key), [
    'income-large', 'expense-small', 'income-small', 'expense-large',
  ]);
  assert.deepEqual(sortActivityRecords(records, 'highest').map((item) => item.key), [
    'expense-large', 'income-large', 'income-small', 'expense-small',
  ]);
  assert.deepEqual(sortActivityRecords(records, 'lowest').map((item) => item.key), [
    'income-small', 'expense-small', 'expense-large', 'income-large',
  ]);
});

test('sorting operates on the filtered records and never mutates their source', () => {
  const filtered = records.filter((item) => item.category !== 'Income');
  const before = [...filtered];
  const sorted = sortActivityRecords(filtered, 'highest');
  assert.deepEqual(sorted.map((item) => item.key), ['expense-large', 'expense-small']);
  assert.deepEqual(filtered, before);
});

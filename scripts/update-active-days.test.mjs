import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateLongestStreak } from './update-active-days.mjs';

test('calculates the longest streak from consecutive contribution days', () => {
  const days = [
    { date: '2026-01-05', contributionCount: 2 },
    { date: '2026-01-01', contributionCount: 1 },
    { date: '2026-01-02', contributionCount: 1 },
    { date: '2026-01-03', contributionCount: 0 },
    { date: '2026-01-04', contributionCount: 1 },
    { date: '2026-01-06', contributionCount: 1 },
  ];

  assert.equal(calculateLongestStreak(days, '2026-01-01', '2026-01-06'), 3);
});

test('limits the streak calculation to the requested date range', () => {
  const days = [
    { date: '2025-12-31', contributionCount: 1 },
    { date: '2026-01-01', contributionCount: 1 },
    { date: '2026-01-02', contributionCount: 1 },
  ];

  assert.equal(calculateLongestStreak(days, '2026-01-01', '2026-01-02'), 2);
});

test('returns zero when there are no contribution days', () => {
  assert.equal(
    calculateLongestStreak([{ date: '2026-01-01', contributionCount: 0 }], '2026-01-01', '2026-01-01'),
    0,
  );
});

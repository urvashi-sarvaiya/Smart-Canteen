import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayRange, evaluateHours, localTime } from '../src/services/canteen.js';

const settings = {
  weeklyHours: { thursday: { opensAt: '08:00', closesAt: '18:00' } },
  holidays: [],
};
const check = (instant, overrides) => evaluateHours({ ...settings, ...overrides }, new Date(instant));

test('Thursday at 07:28 UTC is 12:58 in Kolkata regardless of the host timezone', () => {
  const original = process.env.TZ;
  try {
    for (const host of ['UTC', 'America/Los_Angeles', 'Pacific/Kiritimati', 'Asia/Kolkata']) {
      process.env.TZ = host;
      const instant = new Date('2026-12-17T07:28:00.000Z');
      assert.deepEqual(localTime(instant), { date: '2026-12-17', day: 'thursday', time: '12:58' });
      const result = evaluateHours(settings, instant);
      assert.equal(result.open, true);
      assert.equal(result.checkedAt, instant.toISOString());
      assert.equal(result.nextCheckAt, '2026-12-17T12:30:00.000Z');
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
});

test('08:00 IST is inclusive and 18:00 IST is exclusive down to the millisecond', () => {
  const early = check('2026-12-17T02:29:59.999Z');
  assert.equal(early.open, false);
  assert.equal(early.nextCheckAt, '2026-12-17T02:30:00.000Z');
  assert.equal(check('2026-12-17T02:30:00.000Z').open, true);
  assert.equal(check('2026-12-17T12:29:59.999Z').open, true);
  const closed = check('2026-12-17T12:30:00.000Z');
  assert.equal(closed.open, false);
  assert.equal(closed.nextCheckAt, '2026-12-17T18:30:00.000Z');
});

test('midnight changes the weekday and holiday even while UTC is on the previous day', () => {
  const start = '2026-12-16T18:30:00.000Z';
  const weeklyHours = { thursday: { opensAt: '00:00', closesAt: '18:00' } };
  assert.equal(check('2026-12-16T18:29:59.999Z', { weeklyHours }).day, 'wednesday');
  const midnight = check(start, { weeklyHours, holidays: ['2026-12-16'] });
  assert.equal(midnight.time, '00:00');
  assert.equal(midnight.day, 'thursday');
  assert.equal(midnight.open, true);
  const holiday = check(start, { weeklyHours, holidays: ['2026-12-17'] });
  assert.equal(holiday.holiday, true);
  assert.equal(holiday.open, false);
  assert.equal(holiday.nextCheckAt, '2026-12-17T18:30:00.000Z');
  assert.equal(check('2026-12-18T07:28Z').open, false);
  assert.equal(check('2026-12-17T07:28Z', { weeklyHours: { thursday: null } }).open, false);
});

test('sales dates span local midnights, including across a year boundary', () => {
  const range = dayRange('2026-12-31', '2027-01-01');
  assert.equal(range.$gte.toISOString(), '2026-12-30T18:30:00.000Z');
  assert.equal(range.$lt.toISOString(), '2027-01-01T18:30:00.000Z');
  assert.throws(() => dayRange('2026-02-29', '2026-03-01'), /valid date range/);
  assert.throws(() => dayRange('2026-12-31', '2026-12-30'), /valid date range/);
});

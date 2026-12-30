const test = require('node:test');
const assert = require('node:assert/strict');
const H = require('../public/health-core');
const { normalizeDogs } = require('../api/_lib/dog-health');

test('calendar intervals clamp month ends and leap years without timezone shifts', () => {
  assert.equal(H.nextDate('2026-01-31', 1, 'months'), '2026-02-28');
  assert.equal(H.nextDate('2028-01-31', 1, 'months'), '2028-02-29');
  assert.equal(H.nextDate('2028-02-29', 1, 'years'), '2029-02-28');
  assert.equal(H.nextDate('2026-10-07', 12, 'weeks'), '2026-12-30');
  assert.equal(H.nextDate('2026-12-30', 1, 'days'), '2026-12-31');
});
test('invalid dates, negative/fractional intervals and invalid weights are rejected', () => {
  for (const v of ['2026-02-30', '2026-13-01', '', '30/12/2026']) assert.throws(() => H.date(v));
  for (const v of [-1, 0, 1.5, Infinity, 'abc']) assert.throws(() => H.nextDate('2026-01-01', v, 'days'));
  assert.throws(() => H.nextDate('2026-01-01', 1, 'invalid'));
  for (const v of [-1, 0, 'x', Infinity, 151]) assert.throws(() => H.weight(v));
});
test('server recalculates next date instead of trusting a forged client date', () => {
  const [dog] = normalizeDogs([{ id: 'dog1', name: 'Mel', weight: 10, healthRecords: [
    { id: 'r1', category: 'antiparasitic', product: 'Bravecto', appliedOn: '2026-01-01', duration: 12, unit: 'weeks', nextDue: '2099-01-01', weightKg: 10 },
  ], weightHistory: [{ id: 'w1', date: '2026-01-01', kg: 10 }] }]);
  assert.equal(dog.healthRecords[0].nextDue, '2026-03-26');
  assert.equal(dog.weightHistory[0].kg, 10);
});
test('dog and health record ids must be unique and historical applications cannot be future dates', () => {
  assert.throws(() => normalizeDogs([{ id: 'd', name: 'Mel', weight: 10 }, { id: 'd', name: 'Thor', weight: 15 }]));
  assert.throws(() => H.record({ category: 'vaccine', product: 'Test', appliedOn: '2099-01-01', duration: 1, unit: 'years' }));
  assert.throws(() => H.weighIn({ id: 'w', date: '2099-01-01', kg: 10 }));
});
test('reminders distinguish overdue, today and upcoming by date only', () => {
  assert.equal(H.status('2026-12-29', '2026-12-30').label, 'Atrasada');
  assert.equal(H.status('2026-12-30', '2026-12-30').label, 'Hoje');
  assert.equal(H.status('2027-01-01', '2026-12-30').tone, 'soon');
  assert.equal(H.status('2027-12-30', '2026-12-30').tone, 'scheduled');
});

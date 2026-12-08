const test = require('node:test');
const assert = require('node:assert/strict');
const { _test: { isLateArrival, selectSourceResult } } = require('./index');

// New Jersey, 2026-12-08. The 11:00 PM draw of Dec 7 (305-4891) was not on the
// board at midnight, when the pollers stop. The sweep took today's results
// only, so the slot kept Dec 6 (270-1847) all of the next day.
const TODAY = '2026-12-08';
const dec6 = { numbers: ['2', '7', '0', '-', '1', '8', '4', '7'], date: '2026-12-06' };
const dec7 = {
  numbers: ['3', '0', '5', '-', '4', '8', '9', '1'],
  parts: [['3', '0', '5'], ['4', '8', '9', '1']],
  date: '2026-12-07',
  closed: false
};
const dec8 = { numbers: ['6', '6', '2', '-', '0', '3', '1', '9'], date: '2026-12-08', closed: false };

test("yesterday's draw is late when the slot still shows the day before", () => {
  assert.equal(isLateArrival(dec6, dec7, TODAY), true);
});

test('a slot that already has that draw is left alone', () => {
  assert.equal(isLateArrival({ ...dec7 }, dec7, TODAY), false);
});

test("a lagging source never rolls today's draw back to yesterday's", () => {
  assert.equal(isLateArrival(dec8, dec7, TODAY), false);
});

test('anything older than yesterday is refused', () => {
  const dec5 = { numbers: dec6.numbers, date: '2026-12-05' };
  assert.equal(isLateArrival(dec5, dec6, TODAY), false);
});

test('an empty slot is not filled with an old draw', () => {
  assert.equal(isLateArrival(undefined, dec7, TODAY), false);
  assert.equal(isLateArrival({ numbers: [] }, dec7, TODAY), false);
});

test('yesterday is found across a year end', () => {
  const stored = { numbers: dec6.numbers, date: '2026-12-30' };
  const result = { numbers: dec7.numbers, date: '2026-12-31' };
  assert.equal(isLateArrival(stored, result, '2027-01-01'), true);
});

// The sweep's source choice, with the sources stubbed.
const sweep = {
  logFn: () => {},
  validateResult: () => ({ valid: true }),
  dateOk: date => date === TODAY,
  lateOk: date => date === '2026-12-07'
};
const evening = { time: '11:00 PM', session: 'evening' };
const source = result => ({ scrapeDraw: async () => result });

test('the sweep takes a late draw when no source has one from today', async () => {
  const picked = await selectSourceResult(
    { lotteryId: 'newjersey', sources: ['lotteryusa'] },
    evening,
    { ...sweep, sourceMap: { lotteryusa: source(dec7) } }
  );
  assert.deepEqual(picked, { source: 'lotteryusa', result: dec7 });
});

test("a backup with today's draw beats a primary that is a day behind", async () => {
  const picked = await selectSourceResult(
    { lotteryId: 'newyork', sources: ['newyork', 'lotteryusa'] },
    evening,
    { ...sweep, sourceMap: { newyork: source(dec7), lotteryusa: source(dec8) } }
  );
  assert.deepEqual(picked, { source: 'lotteryusa', result: dec8 });
});

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

// Stand in for conectate's API: each test sets what /sites/env and /sessions answer.
let answer = { site: null, sessions: [] };
require.cache[path.join(__dirname, 'http.js')] = {
  id: 'http', filename: path.join(__dirname, 'http.js'), loaded: true,
  exports: { fetchPage: async (url) => (url.endsWith('/sites/env') ? answer.site : answer.sessions) },
};
const { scrapeDraw } = require('./conectate');

const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santo_Domingo' });
const at = `${today}T04:00:00.000Z`;
const GAMES = { 'Pick 3 Día': 1, 'Pick 4 Día': 2, 'King Lottery Día': 3 };
const draw = { time: '12:30 PM', pick3Name: 'Pick 3 Día', pick4Name: 'Pick 4 Día', quinielaName: 'King Lottery Día' };
let page = 0;

// King's midday draw as conectate posted it on 2026-12-12: 623 / 0351, quiniela 23-03-51.
function post(scores) {
  answer = {
    site: { siteCompanies: [{ siteGames: Object.entries(GAMES).map(([title, game_id]) => ({ title, game_id })) }] },
    sessions: Object.entries(scores).map(([title, score]) => ({ game_id: GAMES[title], sessions: [{ date: at, score }] })),
  };
  // A fresh page address per case keeps the scraper's 30-second cache out of the way.
  return scrapeDraw({ lotteryId: 'kinglottery', pageUrl: `/loterias/king-lottery/${++page}` }, draw);
}
const WHOLE = { 'Pick 3 Día': ['6', '2', '3'], 'Pick 4 Día': ['0', '3', '5', '1'], 'King Lottery Día': ['23', '03', '51'] };

test('a whole, consistent King draw goes on the board', async () => {
  assert.deepEqual(await post(WHOLE), { numbers: ['6', '2', '3', '-', '0', '3', '5', '1'], date: today, closed: false });
});

test('Pick 3 alone, before Pick 4 is posted, waits', async () => {
  assert.equal(await post({ 'Pick 3 Día': WHOLE['Pick 3 Día'] }), null);
});

test('both picks without the quiniela yet wait', async () => {
  assert.equal(await post({ 'Pick 3 Día': WHOLE['Pick 3 Día'], 'Pick 4 Día': WHOLE['Pick 4 Día'] }), null);
});

test('picks the quiniela does not derive from are rejected (the 08-25/08-26 junk)', async () => {
  assert.equal(await post({ ...WHOLE, 'Pick 4 Día': ['2', '9', '8', '1'] }), null);
});

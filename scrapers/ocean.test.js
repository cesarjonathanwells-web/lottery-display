const test = require('node:test');
const assert = require('node:assert');
const cheerio = require('cheerio');
const { _internal: { parseDataBlock, drawsFromData } } = require('./ocean');

const block = (obj) => `<html><body><h1>x</h1><script type="application/json" id="go-results-data">${JSON.stringify(obj)}</script></body></html>`;

test('reads the Gold Ocean data block: posted, pending and 4 Cifras draws', () => {
  const $ = cheerio.load(block({
    v: 1, date: '2026-12-04', latest: 'mediatarde', draws: [
      { game: 'numeros', type: 'manana', key: 'MAÑANA', status: 'posted', numbers: ['71', '14', '63'], oro: '5' },
      { game: 'numeros', type: 'mediatarde', key: 'MEDIA TARDE', status: 'posted', numbers: ['00', '96', '93'], oro: '4' },
      { game: 'numeros', type: 'noche', key: 'NOCHE', status: 'pending', numbers: [], oro: null },
      { game: 'cifras', type: 'cuatromediodia', key: 'MEDIO DIA', status: 'posted', numbers: ['1', '2', '3', '4'], oro: null },
    ],
  }));
  const data = parseDataBlock($);
  assert.strictEqual(data.date, '2026-12-04');
  assert.deepStrictEqual(drawsFromData(data), {
    'MAÑANA': { numbers: ['71', '14', '63'], available: true },
    'MEDIA TARDE': { numbers: ['00', '96', '93'], available: true },
    'NOCHE': { numbers: ['--', '--', '--'], available: false },
  });
});

test('no block, or a broken one, falls back to the old markup', () => {
  assert.strictEqual(parseDataBlock(cheerio.load('<div class="go-card-hero"><h1>DICIEMBRE 4, 2026</h1></div>')), null);
  assert.strictEqual(parseDataBlock(cheerio.load('<script type="application/json" id="go-results-data">{oops</script>')), null);
  assert.strictEqual(parseDataBlock(cheerio.load(block({ v: 2, draws: [] }))), null);
});

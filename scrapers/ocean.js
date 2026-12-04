const cheerio = require('cheerio');
const { fetchPage } = require('./http');
const { getToday, cachedFetch, padNumbers, log } = require('./utils');

const PAGE_URL = 'https://goldoceanlottery.net';
const DRAW_ORDER = ['MAÑANA', 'MEDIO DIA', 'MEDIA TARDE', 'TARDE', 'NOCHE'];

const SPANISH_MONTHS = {
  'ENERO': '01', 'FEBRERO': '02', 'MARZO': '03', 'ABRIL': '04',
  'MAYO': '05', 'JUNIO': '06', 'JULIO': '07', 'AGOSTO': '08',
  'SEPTIEMBRE': '09', 'OCTUBRE': '10', 'NOVIEMBRE': '11', 'DICIEMBRE': '12'
};

const _cache = new Map();
const CACHE_TTL = 30000;

function parseHeroDate($) {
  const text = $('.go-card-hero h1').text().trim();
  // Format: "ABRIL 4, 2026"
  const match = text.match(/^(\w+)\s+(\d+),?\s+(\d{4})$/);
  if (match) {
    const month = SPANISH_MONTHS[match[1].toUpperCase()];
    if (month) return `${match[3]}-${month}-${String(match[2]).padStart(2, '0')}`;
  }
  return getToday();
}

// Since Dec 2026 the site publishes its results as JSON in <script id="go-results-data">
// (a stable contract, independent of the page's wording). Older markup is still parsed below.
function parseDataBlock($) {
  const el = $('#go-results-data').first();
  if (!el.length) return null;
  const raw = el.text() || el.html() || '';
  try {
    const data = JSON.parse(raw);
    if (data && data.v === 1 && Array.isArray(data.draws)) return data;
  } catch (_) { /* fall back to the markup */ }
  return null;
}

function drawsFromData(data) {
  const results = {};
  for (const d of data.draws) {
    if (d.game !== 'numeros' || !DRAW_ORDER.includes(d.key)) continue;
    const posted = d.status === 'posted' && Array.isArray(d.numbers) && d.numbers.length >= 3;
    results[d.key] = posted
      ? { numbers: d.numbers.slice(0, 3).map(String), available: true }
      : { numbers: ['--', '--', '--'], available: false };
  }
  return results;
}

async function fetchAll() {
  return cachedFetch(_cache, PAGE_URL, CACHE_TTL, async () => {
    const html = await fetchPage(PAGE_URL);
    if (!html) return { draws: {}, date: getToday() };
    const $ = cheerio.load(html);
    const data = parseDataBlock($);
    if (data) {
      return { draws: drawsFromData(data), date: /^\d{4}-\d{2}-\d{2}$/.test(data.date || '') ? data.date : getToday() };
    }
    const results = {};
    const date = parseHeroDate($);

    // Parse NUMEROS section from results card
    const resultsCard = $('.go-card-results');
    const numerosSection = resultsCard.find('.mb-4').first();

    numerosSection.find('.go-result-row').each((_, row) => {
      const $row = $(row);
      const label = $row.find('.go-time-label').text().trim();
      if (!label) return;

      const numbers = [];
      $row.find('.go-ball--numeros').each((_, ball) => {
        numbers.push($(ball).text().trim());
      });

      const available = numbers.length > 0 && !numbers.every(n => n === '--');
      results[label] = { numbers, available };
    });

    // Parse hero card — shows the latest completed draw
    const heroCard = $('.go-card-hero');
    if (heroCard.length) {
      const heroNumbers = [];
      heroCard.find('.go-ball--numeros').each((_, ball) => {
        heroNumbers.push($(ball).text().trim());
      });
      const heroAvailable = heroNumbers.length > 0 && !heroNumbers.every(n => n === '--');

      if (heroAvailable) {
        const heroKey = heroNumbers.join(',');
        // Use a Set of captured keys for O(1) lookup
        const capturedKeys = new Set();
        for (const label of DRAW_ORDER) {
          const r = results[label];
          if (r && r.available) capturedKeys.add(r.numbers.join(','));
        }

        if (!capturedKeys.has(heroKey)) {
          const juegoText = heroCard.find('h2').text().trim();
          const labelMatch = juegoText.match(/JUEGO:\s*(.+)/i);
          const heroLabel = labelMatch && labelMatch[1].trim() ? labelMatch[1].trim() : null;

          if (heroLabel && DRAW_ORDER.includes(heroLabel)) {
            results[heroLabel] = { numbers: heroNumbers, available: true };
          } else {
            for (const label of DRAW_ORDER) {
              if (!results[label] || !results[label].available) {
                results[label] = { numbers: heroNumbers, available: true };
                break;
              }
            }
          }
        }
      }
    }

    return { draws: results, date };
  });
}

async function scrapeDraw(scraperConfig, drawConfig) {
  const { draws, date } = await fetchAll();
  const draw = draws[drawConfig.drawLabel];

  if (!draw || !draw.available) return null;

  const numbers = padNumbers(draw.numbers);
  log(`ocean "${drawConfig.drawLabel}" source date: ${date}`);
  return { numbers, date, closed: false };
}

module.exports = { scrapeDraw, _internal: { parseDataBlock, drawsFromData } };

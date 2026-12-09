const test = require('node:test');
const assert = require('node:assert');
const { loadApp } = require('./load');

// Three runners level on total points; the tie-break orders them: speed points, races that scored, latest event.
function setup(tieBreak) {
  const app = loadApp();
  const els = { 'lb-tournament-sel': { value: '1' }, 'lb-area': { innerHTML: '' }, 'lb-heading': { textContent: '' } };
  app.document.getElementById = id => els[id] || null;
  const settings = app.defaultTournamentSettings();
  settings.attendanceBonus = 0; settings.bonusTiers = [];
  if (tieBreak === false) settings.tieBreak = false;
  app.S.tournaments = [{ id: 1, name: 'T1', type: 'parkrun', settings }];
  app.S.runners = ['Ann', 'Bob', 'Cat'].map((name, i) => ({ id: i + 1, name, band: 'A', pbSec: 1300 }));
  app.S.tournamentRunners = { 1: [1, 2, 3].map(rId => ({ rId, baselineSec: 1300 })) };
  app.S.events = [
    { id: 11, tournamentId: 1, locationName: 'X', runNumber: 1, date: '2020-01-04' },
    { id: 12, tournamentId: 1, locationName: 'X', runNumber: 2, date: '2020-01-11' }];
  // band A: 1s faster = 2pt, 21s faster = 4pt, 1s slower = 1pt
  app.S.results = {
    11: { 1: { actualSec: 1299 }, 2: { actualSec: 1279 }, 3: { actualSec: 1301 } },   // Ann 2, Bob 4, Cat 1 points
    12: { 1: { actualSec: 1299 }, 2: { actualSec: 1301 }, 3: { actualSec: 1279 } }    // Ann 2, Bob 1, Cat 4 points: Ann 4, Bob 5, Cat 5 in total
  };
  return { app, els };
}

test('level on total: more speed points wins, then more scoring races, then latest event', () => {
  const { app } = setup();
  app.renderLeaderboard();
  const byName = Object.fromEntries(app.lbScores.map(s => [s.runner.name, s]));
  assert.strictEqual(byName.Bob.total, byName.Cat.total);                    // 5 v 5 level on points
  assert.ok(byName.Bob.total > byName.Ann.total);
  // Bob and Cat have identical speed points and scoring races, so the latest event decides: Cat scored 4 there, Bob 1
  assert.deepStrictEqual(app.lbScores.map(s => s.runner.name), ['Cat', 'Bob', 'Ann']);
  assert.deepStrictEqual(app.lbScores.map(s => s.rank), [1, 2, 3]);
  assert.ok(!app.lbScores.some(s => s.tied));
});

test('tie-break switched off: level totals share a position', () => {
  const { app } = setup(false);
  app.renderLeaderboard();
  assert.deepStrictEqual(app.lbScores.map(s => s.rank), [1, 1, 3]);
  assert.ok(app.lbScores[0].tied && app.lbScores[1].tied && !app.lbScores[2].tied);
});

test('level on every tie-break: still a shared position', () => {
  const { app } = setup();
  app.S.results[12][3] = { actualSec: 1301 }; app.S.results[12][2] = { actualSec: 1301 };   // Bob and Cat identical records
  app.S.results[11][3] = { actualSec: 1279 };
  app.renderLeaderboard();
  const [a, b] = app.lbScores;
  assert.strictEqual(a.rank, b.rank); assert.ok(a.tied && b.tied);
});

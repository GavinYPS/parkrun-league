const test = require('node:test');
const assert = require('node:assert');
const { loadApp } = require('./load');

function appWithTournament() {
  const app = loadApp();
  app.S.tournaments.push({ id: 1778105189351, name: 'T', settings: app.defaultTournamentSettings() });
  return app;
}
const A = app => app.S.tournaments[0].settings.bandTable.A;

// The inline onchange handlers pass the tournament id as a quoted string; a strict
// id comparison used to make every band edit a silent no-op.
test('band edit from the settings panel applies (tournament id arrives as a string)', () => {
  const app = appWithTournament();
  app.btSetFaster('1778105189351', 'A', 4, 'to', '25');
  assert.strictEqual(A(app).find(b => b.pts === 4).maxFaster, 25);
  app.btSetSlower('1778105189351', 'A', 0.5, 'to', '50');
  assert.strictEqual(A(app).find(b => b.pts === 0.5).slowerTo, 50);
});

test('band caption spells out the stored ranges', () => {
  const app = loadApp();
  const cap = app.bandCaptionHtml(app.DEFAULT_BAND_TABLE.A, 'A');
  assert.ok(cap.includes('81s+ faster'));
  assert.ok(cap.includes('21–30s faster'));
  assert.ok(cap.includes('20–45s slower'));
  assert.ok(cap.includes('otherwise 0'));
});

// Every faster time from 0s up to the top tier must land in exactly one tier (no gaps, no overlaps).
function fasterCoverage(app, band) {
  const tiers = A(app).filter(b => b.minFaster != null);
  const out = [];
  for (let s = 0; s <= 400; s++) {
    out.push(tiers.filter(b => s >= b.minFaster && (b.maxFaster == null || s <= b.maxFaster)).length);
  }
  return out;
}
const edit = (app, pts, v) => app.btSetFaster('1778105189351', 'A', pts, 'to', v);
const t5 = app => A(app).find(b => b.pts === 5);

test('lowering a tier limit pulls the next tier start down (no gap)', () => {
  const app = appWithTournament();
  edit(app, 4, '25');
  assert.strictEqual(t5(app).minFaster, 26);
  assert.ok(fasterCoverage(app, 'A').every(n => n === 1));
});

test('raising a tier limit pushes the next tier start up (no overlap), cascading if it swallows a tier', () => {
  const app = appWithTournament();
  edit(app, 4, '35');
  assert.strictEqual(t5(app).minFaster, 36);
  assert.ok(fasterCoverage(app, 'A').every(n => n === 1));
  edit(app, 4, '70');   // beyond the 5pt and 6pt limits
  assert.ok(fasterCoverage(app, 'A').every(n => n === 1));
  assert.strictEqual(app.getBandPtsForRunner(-72, 'A', app.S.tournaments[0].settings).pts >= 6, true);
});

test('blanking a middle tier removes it and neighbours cover the range; blanking the top tier keeps it open-ended', () => {
  const app = appWithTournament();
  edit(app, 4, '');
  assert.strictEqual(A(app).some(b => b.pts === 4), false);
  assert.strictEqual(t5(app).minFaster, 21);
  assert.ok(fasterCoverage(app, 'A').every(n => n === 1));
  edit(app, 8, '');
  assert.strictEqual(A(app).find(b => b.pts === 8).maxFaster, null);
});

test('adding a tier in a blank box slots it in between its neighbours', () => {
  const app = appWithTournament();
  edit(app, 3, '25');   // Band A has no 3pt tier by default; 2pt is 0-20, 4pt is 21-30
  const t3 = A(app).find(b => b.pts === 3);
  assert.strictEqual(t3.minFaster, 21);
  assert.strictEqual(A(app).find(b => b.pts === 4).minFaster, 26);
  assert.ok(fasterCoverage(app, 'A').every(n => n === 1));
});

test('editing the 1pt slower limit moves the start of the 0.5pt tier', () => {
  const app = appWithTournament();
  app.btSetSlower('1778105189351', 'A', 1, 'to', '15');
  const half = A(app).find(b => b.pts === 0.5);
  assert.strictEqual(half.slowerFrom, 16);
  const s = app.S.tournaments[0].settings;
  for (let d = 1; d <= 45; d++) assert.ok(app.getBandPtsForRunner(d, 'A', s).pts > 0, d + 's slower');
});

// ── caption alignment, warnings and customising ──
const TID = '1778105189351';
const stubUi = app => { app.confirm = () => true; app.alert = () => {}; };

test('caption row lines up with the columns (ascending) and flags a skipped level', () => {
  const app = appWithTournament();
  const s = app.S.tournaments[0].settings;
  const html = app.bandCaptionHtml(A(app), 'A', app.btCols(s));
  assert.ok(html.includes('bt-r-skip'), 'band A has no 3pt tier between 2pt and 4pt');
  assert.ok(!html.includes('bt-warn'), 'the skipped cell is the only flag, no extra warning line');
  const sentence = app.bandCaptionHtml(A(app), 'A');
  assert.ok(sentence.indexOf('20–45s slower') < sentence.indexOf('0–19s slower'), 'sentence runs 0.5pt before 1pt');
  assert.ok(sentence.indexOf('0–20s faster') < sentence.indexOf('81s+ faster'), 'and 2pt before 8pt');
});

test('warns about a real hole between tiers', () => {
  const app = appWithTournament();
  const s = app.S.tournaments[0].settings;
  A(app).find(b => b.pts === 4).minFaster = 25;   // 2pt ends 20, 4pt now starts 25
  assert.ok(app.bandCaptionHtml(A(app), 'A', app.btCols(s)).includes('faster 2pt ends at 20s but 4pt starts at 25s'));
});

test('a new slower level chains in and re-flows its neighbours', () => {
  const app = appWithTournament();
  const t = app.S.tournaments[0];
  t.settings.tierCols = {slower: [0.25, 0.5, 1], faster: [2,3,4,5,6,7,8]};
  app.btSetSlower(TID, 'A', 0.25, 'to', '60');
  const lvl = pts => A(app).find(b => b.pts === pts && b.slowerFrom != null);
  assert.strictEqual(lvl(0.25).slowerFrom, 46);   // starts where 0.5pt (20-45) ends
  assert.strictEqual(lvl(0.25).slowerTo, 60);
  app.btSetSlower(TID, 'A', 0.5, 'to', '50');
  assert.strictEqual(lvl(0.25).slowerFrom, 51);
});

test('removing a level drops it from every band and the neighbours close the gap', () => {
  const app = appWithTournament(); stubUi(app);
  app.btRemoveLevel(TID, 'faster', 4);
  const s = app.S.tournaments[0].settings;
  assert.strictEqual(app.btCols(s).faster.includes(4), false);
  ['A','B','C'].forEach(b => assert.strictEqual(s.bandTable[b].some(x => x.pts === 4), false));
  assert.strictEqual(A(app).find(b => b.pts === 5).minFaster, 21);   // 2pt ends 20 -> next level starts 21
});

test('adding and removing a band is saved and survives a reload', () => {
  const app = appWithTournament(); stubUi(app);
  app.btAddBand(TID);
  assert.strictEqual(app.BAND_LABELS.join(''), 'ABCDEFGH');
  assert.strictEqual(app.BAND_SEC_RANGES.H[0], app.BAND_SEC_RANGES.G[1] + 1);
  assert.ok(app.S.tournaments[0].settings.bandTable.H.length > 0, 'starts as a copy of band G');
  const saved = app.localStorage.getItem(app.STORE_KEY);
  const app2 = loadApp({ [app.STORE_KEY]: saved });
  assert.strictEqual(app2.BAND_LABELS.join(''), 'ABCDEFGH');
  assert.strictEqual(app2.suggestBand(app2.BAND_SEC_RANGES.H[0] + 10), 'H');
  app.btRemoveBand(TID);
  assert.strictEqual(app.BAND_LABELS.join(''), 'ABCDEFG');
  assert.strictEqual(app.S.tournaments[0].settings.bandTable.H, undefined);
});

test('cannot remove a band that still has runners', () => {
  const app = appWithTournament(); stubUi(app);
  app.S.runners.push({ id: 1, name: 'x', band: 'G' });
  app.btRemoveBand(TID);
  assert.strictEqual(app.BAND_LABELS.join(''), 'ABCDEFG');
});

test('scoring can be copied between tournaments and saved as the default for new ones', () => {
  const app = appWithTournament(); stubUi(app);
  app.S.tournaments[0].settings.bandTable.A.find(b => b.pts === 8).minFaster = 99;
  app.btSetClubDefault(TID);
  assert.strictEqual(app.defaultTournamentSettings().bandTable.A.find(b => b.pts === 8).minFaster, 99);
  app.S.tournaments.push({ id: 2, name: 'T2', settings: app.defaultTournamentSettings() });
  app.S.tournaments[1].settings.bandTable.A = [{ pts: 2, minFaster: 0, maxFaster: null }];
  app.document.getElementById = id => (id === 'bt-copy-src-2' ? { value: String(TID) } : null);
  app.btCopyFrom('2');
  assert.strictEqual(app.S.tournaments[1].settings.bandTable.A.find(b => b.pts === 8).minFaster, 99);
});

test('removing the open-ended top level makes the next level open-ended', () => {
  const app = appWithTournament(); stubUi(app);
  app.btRemoveLevel(TID, 'faster', 8);
  const fa = A(app).filter(b => b.minFaster != null).sort((a, b) => b.pts - a.pts);
  assert.strictEqual(fa[0].maxFaster, null);
});

test('applyBandDefs re-applies saved bands after S is replaced', () => {
  const app = appWithTournament(); stubUi(app);
  app.btAddBand(TID);
  app.S = JSON.parse(app.localStorage.getItem(app.STORE_KEY));
  app.BAND_LABELS.length = 7; app.BAND_LABELS.splice(0, 7, 'A','B','C','D','E','F','G');
  app.applyBandDefs();
  assert.strictEqual(app.BAND_LABELS.join(''), 'ABCDEFGH');
});

test('slower range cells show negative numbers, faster stay positive', () => {
  const app = appWithTournament();
  const html = app.bandCaptionHtml(A(app), 'A', app.btCols(app.S.tournaments[0].settings));
  assert.ok(html.includes('bt-r-s">−45 to −20<'));
  assert.ok(html.includes('bt-r-s">−19 to −1<'));
  assert.ok(html.includes('bt-r-f">0–20<'));
});

test('a limit that overruns its neighbour is flagged with a yellow warning', () => {
  const app = appWithTournament();
  const cap = { innerHTML: '' };
  app.document.getElementById = id => (id === 'bs-cap-' + TID + '-A' ? cap : null);
  app.btSetSlower(TID, 'A', 1, 'to', '50');   // 0.5pt used to end at 45, so it has to move to 51
  assert.ok(cap.innerHTML.includes('bt-warn-y') && cap.innerHTML.includes('0.5pt slower limit moved to 51s'));
  cap.innerHTML = '';
  app.btSetSlower(TID, 'A', 1, 'to', '19');   // a clean edit shows nothing yellow
  assert.ok(!cap.innerHTML.includes('bt-warn-y'));
});

test('undo puts settings, bands and ranges back to how they were when the panel opened', () => {
  const app = appWithTournament(); stubUi(app);
  app.btOrig[TID] = app.btSnapshot();
  const before = JSON.stringify(app.S.tournaments[0].settings.bandTable);
  app.btSetSlower(TID, 'A', 1, 'to', '30');
  app.btAddBand(TID);
  assert.notStrictEqual(app.btSnapshot(), app.btOrig[TID]);
  app.btUndo(TID);
  assert.strictEqual(app.btSnapshot(), app.btOrig[TID]);
  assert.strictEqual(JSON.stringify(app.S.tournaments[0].settings.bandTable), before);
  assert.strictEqual(app.BAND_LABELS.join(''), 'ABCDEFG');
  assert.strictEqual(app.resetBandTable, undefined, 'the Reset-to-defaults action is gone');
});

test('on-baseline is a faster-tier result, and the range row says so', () => {
  const app = appWithTournament();
  const s = app.S.tournaments[0].settings;
  assert.strictEqual(app.getBandPtsForRunner(0, 'A', s).pts, 2);   // 0s counts as the lowest faster tier
  const html = app.bandCaptionHtml(A(app), 'A', app.btCols(s));
  assert.ok(html.includes('bt-r-s">−19 to −1<'), 'slower starts at 1s');
  assert.strictEqual((html.match(/data-div="1"/g) || []).length, 1, 'one divider, before the first faster level');
});

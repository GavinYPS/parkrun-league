// Default state, localStorage load, persist()

function defaultTournamentSettings() {
  // A club default saved from a tournament's settings ("Use for new tournaments") wins over the built-in table.
  var d = (typeof S !== 'undefined' && S && S.defaultScoring) ? S.defaultScoring : null;
  var out = {
    attendanceBonus: 2,
    wildcardBonus: 2,
    volunteerBonus: 1,
    volunteerMaxSessions: 1,
    bonusTiers: [{minRuns:7,points:4},{minRuns:3,points:3}],
    bandTable: JSON.parse(JSON.stringify(d ? d.bandTable : DEFAULT_BAND_TABLE))
  };
  if (d && d.tierCols) out.tierCols = JSON.parse(JSON.stringify(d.tierCols));
  if (d && d.baselineMode) out.baselineMode = d.baselineMode;
  return out;
}

function defaultState() {
  return {runners:[],tournaments:[],locations:[],events:[],results:{},activityTypes:['parkrun','10k'],tournamentRunners:{}};
}

var S = (function() {
  try {
    var r = localStorage.getItem(STORE_KEY);
    if (r) {
      var p = JSON.parse(r);
      if (!p.tournaments) p.tournaments = [];
      if (!p.locations) p.locations = [];
      if (!p.events) p.events = [];
      if (!p.results) p.results = {};
      if (!p.activityTypes) p.activityTypes = ['parkrun','10k'];
      if (!p.tournamentRunners) p.tournamentRunners = {};
      p.tournaments.forEach(function(t) { if (!t.settings) t.settings = defaultTournamentSettings(); });
      p.locations.forEach(function(l) {
        if (l.eventPage && !l.eventPage.match(/^https?:\/\//)) l.eventPage = 'https://' + l.eventPage;
        if (l.resultsUrl && !l.resultsUrl.match(/^https?:\/\//)) l.resultsUrl = 'https://' + l.resultsUrl;
      });
      return p;
    }
  } catch(e) {}
  return defaultState();
})();

// Band letters and their time ranges are club-wide and saved in S.bandDefs (they used to reset on reload).
// Also called after a cloud load replaces S.
function applyBandDefs() {
  if (!(S.bandDefs && S.bandDefs.labels && S.bandDefs.labels.length)) return;
  BAND_LABELS.length = 0;
  S.bandDefs.labels.forEach(function(l) {
    var r = S.bandDefs.ranges && S.bandDefs.ranges[l]; if (!r) return;
    var m = function(x) { return Math.floor(x / 60) + ':' + ('0' + (x % 60)).slice(-2); };
    BAND_LABELS.push(l); BAND_SEC_RANGES[l] = r; BAND_TIME_RANGES[l] = m(r[0]) + '-' + m(r[1]);
  });
}
applyBandDefs();

function persist() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch(e) {} }

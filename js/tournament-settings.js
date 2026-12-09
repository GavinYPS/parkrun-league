// Per-tournament scoring settings panel

var btOrig = {};   // settings as they were when each panel was opened, for Undo

function toggleTournamentSettings(tid) {
  var bodyEl = document.getElementById('tbody-' + tid); if (!bodyEl) return;
  var existingId = 'settings-panel-' + tid; var existing = document.getElementById(existingId);
  if (existing) { existing.remove(); return; }
  var panel = document.createElement('div'); panel.id = existingId; panel.style.cssText = 'margin-bottom:.75rem;';
  btOrig[tid] = btSnapshot();
  panel.innerHTML = buildSettingsPanel(tid); bodyEl.prepend(panel);
}

// Level columns for a tournament: the saved/default list plus any points value found in its band table, ascending.
function btCols(s) {
  var c = s.tierCols || {slower: [0.5, 1], faster: [2, 3, 4, 5, 6, 7, 8]};
  var sl = c.slower.slice(), fa = c.faster.slice(), tbl = s.bandTable || {};
  Object.keys(tbl).forEach(function(band) { tbl[band].forEach(function(b) {
    var arr = b.minFaster != null ? fa : (b.slowerFrom != null ? sl : null);
    if (arr && arr.indexOf(b.pts) < 0) arr.push(b.pts);
  }); });
  var asc = function(a, b) { return a - b; };
  return {slower: sl.sort(asc), faster: fa.sort(asc)};
}

// Caption under a band's inputs. With `cols` it also draws the ranges in the same columns as the boxes above
// (desktop) and lists warnings; the sentence version is what small screens show.
function bandCaptionHtml(brackets, band, cols) {
  var cap = [];
  brackets.filter(function(b){ return b.slowerFrom != null; }).sort(function(a,b){ return a.pts - b.pts; }).forEach(function(b){ cap.push(b.slowerFrom + '–' + b.slowerTo + 's slower &rarr; <b>' + b.pts + '</b>'); });
  brackets.filter(function(b){ return b.minFaster != null; }).sort(function(a,b){ return a.pts - b.pts; }).forEach(function(b){ cap.push((b.maxFaster == null ? b.minFaster + 's+' : b.minFaster + '–' + b.maxFaster + 's') + ' faster &rarr; <b>' + b.pts + '</b>'); });
  var text = '<b>Band ' + band + ':</b> ' + cap.join(' &nbsp;&middot;&nbsp; ') + ' &nbsp;&middot;&nbsp; otherwise 0';
  if (!cols) return text;
  var warns = [];
  var sl = brackets.filter(function(b){ return b.slowerFrom != null; }).sort(function(a,b){ return b.pts - a.pts; });   // nearest baseline first
  var fa = brackets.filter(function(b){ return b.minFaster != null; }).sort(function(a,b){ return a.pts - b.pts; });
  // A level with no tier that sits between two used levels is a skipped level (e.g. no 3pt between 2pt and 4pt).
  function cell(list, pts, isSlower, usedPts) {
    var b = list.find(function(x){ return x.pts === pts; });
    if (b) return '<span class="bt-r ' + (isSlower ? 'bt-r-s' : 'bt-r-f') + '">' + (isSlower ? '−' + b.slowerTo + ' to ' + '−' + Math.max(1, b.slowerFrom) : (b.maxFaster == null ? b.minFaster + '+' : b.minFaster + '–' + b.maxFaster)) + '</span>';
    var between = usedPts.some(function(p){ return p < pts; }) && usedPts.some(function(p){ return p > pts; });
    return '<span class="bt-r bt-r-gap' + (between ? ' bt-r-skip' : '') + '"' + (between ? ' title="No ' + pts + 'pt tier: the levels either side of it cover the range"' : '') + '>' + (between ? 'skipped' : '–') + '</span>';
  }
  var slUsed = sl.map(function(b){ return b.pts; }), faUsed = fa.map(function(b){ return b.pts; });
  var row = '<div class="bt-grid bt-rng" style="--bt-n:' + (cols.slower.length + cols.faster.length) + ';"><span></span><span class="bt-r bt-r-lab">Range (s)</span>'
    + cols.slower.map(function(p){ return cell(sl, p, true, slUsed); }).join('')
    + cols.faster.map(function(p, k){ var h = cell(fa, p, false, faUsed); return k === 0 ? h.replace('<span', '<span data-div="1"') : h; }).join('') + '</div>';
  // Real holes/overlaps between neighbouring tiers (can come from imported or hand-edited data).
  fa.forEach(function(b, k) { var p = fa[k - 1]; if (p && p.maxFaster != null && b.minFaster !== p.maxFaster + 1) warns.push('faster ' + p.pts + 'pt ends at ' + p.maxFaster + 's but ' + b.pts + 'pt starts at ' + b.minFaster + 's'); });
  sl.forEach(function(b, k) { var p = sl[k - 1]; if (p && b.slowerFrom !== p.slowerTo + 1) warns.push('slower ' + p.pts + 'pt ends at ' + p.slowerTo + 's but ' + b.pts + 'pt starts at ' + b.slowerFrom + 's'); });
  if (fa.length && fa[0].minFaster > 0) warns.push('0–' + (fa[0].minFaster - 1) + 's faster scores 0');
  if (sl.length && sl[0].slowerFrom > 0) warns.push('0–' + (sl[0].slowerFrom - 1) + 's slower scores 0');
  if (!fa.length) warns.push('no faster levels set, so any faster run scores 0');
  if (!sl.length) warns.push('no slower levels set, so any slower run scores 0');
  return row + '<div class="bt-capt-text">' + text + '</div>'
    + (warns.length ? '<div class="bt-warn">&#9888; ' + warns.join(' &nbsp;&middot;&nbsp; ') + '</div>' : '');
}

function buildSettingsPanel(tid) {
  var t = getTournament(tid); if (!t) return '';
  var s = t.settings;
  var tEvents = S.events.filter(function(e) { return e.tournamentId === tid; }).sort(function(a,b) { if (a.date && b.date) return a.date.localeCompare(b.date); return a.runNumber - b.runNumber; });
  var wcRows = tEvents.length ? tEvents.map(function(ev) {
    var loc = getLocation(ev.locationId); var isWc = ev.wildcard === true;
    var label = '#' + ev.runNumber + (ev.date ? ' &middot; ' + fmtDate(ev.date) : '') + (loc ? ' &middot; ' + loc.name : '');
    return '<label style="display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid var(--border);cursor:pointer;font-size:12px;color:var(--text2);">'
      + '<input type="checkbox" ' + (isWc ? 'checked' : '') + ' onchange="toggleWildcard(' + ev.id + ')" style="width:14px;height:14px;accent-color:#c084fc;flex-shrink:0;"/>'
      + '<span style="flex:1;">' + label + '</span>' + (isWc ? '<span class="badge badge-wc" style="font-size:9px;">&#9889;</span>' : '') + '</label>';
  }).join('') : '<div style="font-size:12px;color:var(--text3);padding:4px 0;">No events added yet.</div>';

  var tierRows = s.bonusTiers.map(function(tier, i) {
    return '<div style="display:grid;grid-template-columns:1fr 1fr 28px;gap:5px;align-items:center;margin-bottom:5px;">'
      + '<input type="number" value="' + tier.minRuns + '" min="1" class="text-mono" style="padding:5px 7px;font-size:13px;" onchange="updateTier(' + tid + ',' + i + ',\'minRuns\',this.value)"/>'
      + '<input type="number" value="' + tier.points + '" class="text-mono" style="padding:5px 7px;font-size:13px;" onchange="updateTier(' + tid + ',' + i + ',\'points\',this.value)"/>'
      + '<button class="btn btn-sm btn-danger" onclick="removeTier(' + tid + ',' + i + ')" style="padding:4px 6px;font-size:13px;">&#10005;</button></div>';
  }).join('');

  var bandTable = getBandTable(s);
  // Number line: slower tiers left (red), 0 anchor centre, faster tiers right (green)
  // Slower: 0.5pt (needs upper bound only — lower is open), 1pt (upper bound, lower=0)
  // Faster: 2,3,4,5,6,7,8pt (lower bound only — upper is the next tier's lower - 1, or open for 8pt)
  var cols = btCols(s);
  var SLOWER_TIERS = cols.slower;   // ascending points, so the level nearest the baseline is on the right
  var FASTER_TIERS = cols.faster;
  var nCols = SLOWER_TIERS.length + FASTER_TIERS.length;
  var gridVar = '--bt-n:' + nCols + ';';
  var slowerBg  = 'var(--red-bg)';           var fasterBg  = 'rgba(106,176,76,.08)';
  var slowerCol = 'var(--red)';              var fasterCol = 'var(--green)';
  var inpS = 'padding:3px 4px;font-size:11px;width:100%;text-align:center;font-family:SF Mono,Fira Code,monospace;border-radius:3px;box-sizing:border-box;';

  function mkCell(val, onch, isSlower, readOnly, pt) {
    var bg  = isSlower ? slowerBg  : fasterBg;
    var col = isSlower ? slowerCol : fasterCol;
    var bdr = isSlower ? 'rgba(224,90,90,.25)' : 'rgba(106,176,76,.25)';
    return '<label class="bt-cell"><span class="bt-pt" style="color:' + col + ';">' + (isSlower ? '▼' : '▲') + pt + 'pt</span><input type="number" min="0" value="' + (val != null ? val : '') + '" placeholder="—"'
      + ' style="' + inpS + 'background:' + bg + ';color:' + col + ';border:1px solid ' + bdr + ';' + (readOnly ? 'opacity:.35;' : '') + '"'
      + (readOnly ? ' disabled' : ' onchange="' + onch + '"') + '/></label>';
  }

  // Columns: band | baseline | slower levels ascending | faster levels ascending (count follows the tournament's levels)
  var bandHdr =
    // Row 1: direction banners
    '<div class="bt-grid bt-hdr" style="' + gridVar + 'padding:3px 6px 2px;border-bottom:1px solid var(--border2);align-items:center;">'
    + '<span></span><span></span>'
    + '<div style="grid-column:span ' + SLOWER_TIERS.length + ';text-align:center;font-size:11px;font-weight:700;color:' + slowerCol + ';background:' + slowerBg + ';border-radius:3px;padding:3px 0;">▼ Slower than baseline</div>'
    + '<div data-div="1" style="grid-column:span ' + FASTER_TIERS.length + ';text-align:center;font-size:11px;font-weight:700;color:' + fasterCol + ';background:' + fasterBg + ';border-radius:3px;padding:3px 0;">▲ Faster than baseline</div>'
    + '</div>'
    // Row 2: pt labels (each with a small x to drop that level from every band)
    + '<div class="bt-grid bt-hdr" style="' + gridVar + 'padding:2px 6px;border-bottom:1px solid var(--border2);align-items:center;">'
    + '<span style="font-size:11px;color:var(--text3);">Band</span>'
    + '<span style="font-size:11px;color:var(--text3);">Baseline</span>'
    + SLOWER_TIERS.map(function(p){ return '<span style="text-align:center;font-size:12px;font-weight:700;color:' + slowerCol + ';">' + p + 'pt<button class="bt-x" title="Remove the ' + p + 'pt level from every band" onclick="btRemoveLevel(\'' + tid + '\',\'slower\',' + p + ')">&#10005;</button></span>'; }).join('')
    + FASTER_TIERS.map(function(p){ return '<span style="text-align:center;font-size:12px;font-weight:700;color:' + fasterCol + ';">' + p + 'pt<button class="bt-x" title="Remove the ' + p + 'pt level from every band" onclick="btRemoveLevel(\'' + tid + '\',\'faster\',' + p + ')">&#10005;</button></span>'; }).join('').replace('<span', '<span data-div="1"')
    + '</div>'
    // Row 3: threshold labels
    + '<div class="bt-grid bt-hdr" style="' + gridVar + 'padding:1px 6px;border-bottom:1px solid var(--border2);align-items:center;">'
    + '<span></span><span style="font-size:10px;color:var(--text3);">mm:ss–mm:ss</span>'
    + SLOWER_TIERS.map(function(p){ return '<span style="font-size:10px;color:' + slowerCol + ';text-align:center;">up to s</span>'; }).join('')
    + FASTER_TIERS.map(function(p){ return '<span style="font-size:10px;color:' + fasterCol + ';text-align:center;">up to s</span>'; }).join('').replace('<span', '<span data-div="1"')
    + '</div>';

  var bandRows = bandHdr + BAND_LABELS.map(function(band) {
    var range    = BAND_SEC_RANGES[band];
    var brackets = bandTable[band] || [];
    function getB(pts) { return brackets.find(function(b){ return b.pts === pts && b.minFaster != null; }); }

    var slowerCells = SLOWER_TIERS.map(function(p) {
      var b = brackets.find(function(x){ return x.pts === p && x.slowerFrom != null; }) || {};
      return mkCell(b.slowerTo != null ? b.slowerTo : null, 'btSetSlower(\'' + tid + '\',\'' + band + '\',' + p + ',\'to\',this.value)', true, false, p);
    }).join('');

    var fasterCells = FASTER_TIERS.map(function(p) {
      var b = getB(p) || {};
      return mkCell(b.maxFaster != null ? b.maxFaster : null, 'btSetFaster(\'' + tid + '\',\'' + band + '\',' + p + ',\'to\',this.value)', false, false, p);
    }).join('').replace('<label', '<label data-div="1"');

    var bi = BAND_LABELS.indexOf(band), prevR = bi > 0 ? BAND_SEC_RANGES[BAND_LABELS[bi - 1]] : null;
    var rangeWarn = prevR && range[0] !== prevR[1] + 1 ? '<div class="bt-warn">&#9888; ' + (range[0] > prevR[1] + 1 ? 'gap: runners between ' + sTime(prevR[1] + 1) + ' and ' + sTime(range[0] - 1) + ' fall in no band' : 'overlaps band ' + BAND_LABELS[bi - 1] + ' (which ends ' + sTime(prevR[1]) + ')') + '</div>' : '';
    return '<div style="border-bottom:1px solid var(--border);padding:3px 6px 6px;"><div class="bt-grid" style="' + gridVar + '">'
      + '<span style="font-family:Barlow Condensed,sans-serif;font-weight:800;font-size:15px;color:var(--orange);">' + band + '</span>'
      + '<input type="text" value="' + sTime(range[0]) + '–' + sTime(range[1]) + '" class="text-mono"'
      + ' style="padding:3px 4px;font-size:11px;width:100%;" onchange="updateBandRange(\'' + tid + '\',\'' + band + '\',this.value)"/>'
      + slowerCells
      + fasterCells
      + '</div>' + rangeWarn + '<div class="bs-cap" id="bs-cap-' + tid + '-' + band + '">' + bandCaptionHtml(brackets, band, cols) + '</div></div>';
  }).join('');

  return '<div class="card card-accent u-mb-0" onchange="var u=document.getElementById(\'bt-undo-' + tid + '\'); if (u) u.disabled = btSnapshot() === btOrig[\'' + tid + '\'];"><div class="card-title">Scoring Settings</div>'
    + '<div class="ss-grid">'
    // Col 1: Attendance + Wildcard
    + '<div>'
    + '<div class="ss-label">&#9989; Attendance Bonus</div>'
    + '<p class="u-hint-11-sm">Points awarded to every runner who races at an event (has a recorded time).</p>'
    + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:1rem;"><input style="padding:5px 8px;font-size:13px;max-width:70px;" type="number" id="attendance-bonus-' + tid + '" value="' + (s.attendanceBonus || 0) + '" min="0" class="text-mono" onchange="updateAttendanceBonus(' + tid + ',this.value)"/><span class="u-sub-12">pts per race</span></div>'
    + '<div class="ss-label">&#129309; Volunteer Bonus</div>'
    + '<p class="u-hint-11-sm">Flat points for attending as a volunteer. Separate from race attendance bonus.</p>'
    + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:1rem;"><input style="padding:5px 8px;font-size:13px;max-width:70px;" type="number" id="volunteer-bonus-' + tid + '" value="' + (s.volunteerBonus || 0) + '" min="0" class="text-mono" onchange="updateVolunteerBonus(' + tid + ',this.value)"/><span class="u-sub-12">pts per session</span></div>'
    + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:1rem;"><input style="padding:5px 8px;font-size:13px;max-width:70px;" type="number" id="volunteer-max-' + tid + '" value="' + (s.volunteerMaxSessions != null ? s.volunteerMaxSessions : 1) + '" min="0" class="text-mono" onchange="updateVolunteerMax(' + tid + ',this.value)"/><span class="u-sub-12">max sessions per tournament <span style="color:var(--text3);">(0 = unlimited)</span></span></div>'
    + '<div class="ss-label">&#9889; Wildcard Events</div>'
    + '<p class="u-hint-11-sm">Special events where all attendees get bonus points instead of band scoring.</p>'
    + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:.5rem;"><input style="padding:5px 8px;font-size:13px;max-width:70px;" type="number" id="wildcard-bonus-' + tid + '" value="' + (s.wildcardBonus || 2) + '" min="0" class="text-mono" onchange="updateWildcardBonus(' + tid + ',this.value)"/><span class="u-sub-12">pts per wildcard</span></div>'
    + '</div>'
    // Col 2: Wildcard event toggles
    + '<div>'
    + '<div class="ss-label">&#9889; Wildcard Event Selection</div>'
    + '<div style="max-height:160px;overflow-y:auto;">' + wcRows + '</div>'
    + '</div>'
    // Col 3: Bonus tiers
    + '<div>'
    + '<div class="ss-label">&#127919; Attendance Bonus Tiers</div>'
    + '<p class="u-hint-11-sm">Extra bonus for runners who race at multiple events. Highest qualifying tier wins. Volunteer sessions do not count.</p>'
    + '<div style="display:grid;grid-template-columns:1fr 1fr 28px;gap:5px;font-size:10px;color:var(--text3);margin-bottom:4px;"><span>Min events</span><span>Pts</span><span></span></div>'
    + '<div id="tiers-list-' + tid + '">' + tierRows + '</div>'
    + '<button class="btn btn-sm" style="margin-top:4px;" onclick="addTier(' + tid + ')">+ Add Tier</button>'
    + '</div>'
    + '</div>'
    // Band scoring — full width
    + '<div style="border-top:1px solid var(--border);padding-top:1rem;">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.5rem;">'
    + '<div class="ss-label u-mb-0">&#9201; Band Scoring (A–G)</div>'
    + '</div>'
    + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:.5rem;flex-wrap:wrap;"><span class="u-sub-12"><b>Baseline used for scoring</b></span><select onchange="updateBaselineMode(' + tid + ',this.value)" style="padding:5px 8px;font-size:13px;max-width:260px;"><option value="start"' + (s.baselineMode !== 'best' ? ' selected' : '') + '>Start of tournament baseline</option><option value="best"' + (s.baselineMode === 'best' ? ' selected' : '') + '>Best time so far (updates when beaten)</option></select></div>'
    + '<label style="display:flex;align-items:center;gap:8px;margin-bottom:.5rem;font-size:13px;"><input type="checkbox"' + (s.tieBreak !== false ? ' checked' : '') + ' onchange="updateTieBreak(' + tid + ',this.checked)"/> <span><b>Break ties on the leaderboard</b> &mdash; speed points, then races that scored, then latest event (untick to share positions)</span></label>'
    + '<p class="u-hint-11-sm">Each box is the <b>most seconds</b> slower or faster than the runner&rsquo;s baseline PR that still earns those points; the next tier starts where the previous one ends. Blank = tier not used. A run exactly on baseline (0s) counts as the lowest <b>faster</b> tier; slower starts at 1s. The line under each band spells out the ranges currently in force.</p>'
    + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:.5rem;align-items:center;">'
    + '<button class="btn btn-sm" onclick="btAddLevel(\'' + tid + '\',\'faster\')">+ Faster level</button>'
    + '<button class="btn btn-sm" onclick="btAddLevel(\'' + tid + '\',\'slower\')">+ Slower level</button>'
    + '<button class="btn btn-sm" onclick="btAddBand(\'' + tid + '\')">+ Band ' + String.fromCharCode(BAND_LABELS[BAND_LABELS.length - 1].charCodeAt(0) + 1) + '</button>'
    + '<button class="btn btn-sm btn-danger" onclick="btRemoveBand(\'' + tid + '\')">Remove band ' + BAND_LABELS[BAND_LABELS.length - 1] + '</button>'
    + '</div>'
    + '<div style="border:1px solid var(--border);border-radius:var(--radius-sm);overflow:hidden;overflow-x:auto;" id="bands-list-' + tid + '">' + bandRows + '</div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:.6rem;">'
    + '<span class="u-sub-12">Reuse this scoring:</span>'
    + '<select id="bt-copy-src-' + tid + '" style="padding:5px 8px;font-size:13px;max-width:220px;"><option value="">Copy from another tournament…</option>' + S.tournaments.filter(function(o){ return o.id !== tid && o.settings && o.settings.bandTable; }).map(function(o){ return '<option value="' + o.id + '">' + o.name + '</option>'; }).join('') + '</select>'
    + '<button class="btn btn-sm" onclick="btCopyFrom(\'' + tid + '\')">Copy</button>'
    + '<button class="btn btn-sm" onclick="btSetClubDefault(\'' + tid + '\')" title="New tournaments will start with this band scoring">Use for new tournaments</button>'
    + '</div>'
    + '</div>'
    + '<div style="display:flex;gap:8px;margin-top:1rem;align-items:center;">'
    + '<button class="btn btn-sm btn-primary" onclick="saveSettingsInline(' + tid + ')">Save Settings</button>'
    + '<button class="btn btn-sm" id="bt-undo-' + tid + '" onclick="btUndo(\'' + tid + '\')" title="Put every setting back to how it was when this panel was opened"' + (btOrig[tid] === undefined || btSnapshot() === btOrig[tid] ? ' disabled' : '') + '>Undo changes</button>'
    + '<span id="settings-saved-' + tid + '" style="font-size:13px;color:var(--green);display:none;">Saved</span>'
    + '<button class="btn btn-sm" onclick="document.getElementById(\'settings-panel-' + tid + '\').remove()" style="margin-left:auto;">Close</button>'
    + '</div></div>';
}

function btEnsureTable(tid) {
  var t = getTournament(parseInt(tid)); if (!t) return null;
  if (!t.settings.bandTable) t.settings.bandTable = JSON.parse(JSON.stringify(DEFAULT_BAND_TABLE));
  return t;
}
function btRefresh(tid) {
  var p = document.getElementById('settings-panel-' + tid); if (p) p.innerHTML = buildSettingsPanel(tid);
}
function btUpdate(tid, band, bi, field, val) {
  var t = btEnsureTable(tid); if (!t) return;
  var brackets = t.settings.bandTable[band];
  if (!brackets) return;
  var sorted = brackets.slice().sort(function(a,b){ return b.pts - a.pts; });
  var b = sorted[bi]; if (!b) return;
  var num = parseFloat(val);
  if (field === 'pts') { b.pts = isNaN(num) ? 0 : num; }
  else if (field === 'from') {
    if (b.minFaster != null) b.minFaster = isNaN(num) ? 0 : num;
    else b.minSlower = isNaN(num) ? 0 : num;
  } else if (field === 'to') {
    if (b.maxSlower != null) b.maxSlower = isNaN(num) ? 0 : num;
  }
}
function btRemove(tid, band, bi) {
  var t = btEnsureTable(tid); if (!t) return;
  var brackets = t.settings.bandTable[band]; if (!brackets) return;
  var sorted = brackets.slice().sort(function(a,b){ return b.pts - a.pts; });
  var target = sorted[bi]; if (!target) return;
  t.settings.bandTable[band] = brackets.filter(function(b) { return b !== target; });
  btRefresh(tid);
}
function btAdd(tid, band, isFaster) {
  var t = btEnsureTable(tid); if (!t) return;
  if (!t.settings.bandTable[band]) t.settings.bandTable[band] = [];
  if (isFaster) t.settings.bandTable[band].push({pts:1, minFaster:0});
  else t.settings.bandTable[band].push({pts:0.5, maxSlower:30, minSlower:0});
  btRefresh(tid);
}
function updateBandTable(tid, band, pts, val) {
  var t = btEnsureTable(tid); if (!t) return;
  var sec = parseFloat(val);
  var brackets = t.settings.bandTable[band] || [];
  brackets = brackets.filter(function(b) { return b.pts !== pts; });
  if (!isNaN(sec) && sec >= 0 && val !== '') brackets.push({pts:pts, minFaster:sec});
  t.settings.bandTable[band] = brackets;
}

function updateBandRange(tid, band, val) {
  // Accept "mm:ss–mm:ss" or "mm:ss-mm:ss"
  var parts = val.split(/[–\-]/);
  var from = tSec(parts[0] && parts[0].trim());
  var to   = tSec(parts[1] && parts[1].trim());
  if (from != null) BAND_SEC_RANGES[band][0] = from;
  if (to   != null) BAND_SEC_RANGES[band][1] = to;
  BAND_TIME_RANGES[band] = sTime(BAND_SEC_RANGES[band][0]) + '-' + sTime(BAND_SEC_RANGES[band][1]);
  btSaveBandDefs(); persist(); btRefresh(tid);   // ranges used to reset on reload; now saved, and the gap/overlap warnings refresh
}
function btSetFaster(tid, band, pts, field, val) {
  // Boxes hold each tier's upper limit; neighbouring tiers re-flow so there are never gaps or overlaps.
  var t = btEnsureTable(tid); if (!t) return;
  if (!t.settings.bandTable[band]) t.settings.bandTable[band] = [];
  var tbl = t.settings.bandTable[band];
  var asc = function(a,b){ return a.pts - b.pts; };
  var chain = tbl.filter(function(b){ return b.minFaster != null; }).sort(asc);
  var existing = chain.find(function(b){ return b.pts === pts; });
  var sec = parseInt(val); var blank = isNaN(sec) || val === '';
  if (blank) {
    if (existing && existing !== chain[chain.length - 1]) tbl.splice(tbl.indexOf(existing), 1);  // blank = tier unused, neighbours cover its range
    else if (existing) existing.maxFaster = null;                                               // top tier is open-ended
  } else {
    if (!existing) { existing = {pts: pts, minFaster: 0, maxFaster: null}; tbl.push(existing); }
    existing.maxFaster = sec;
  }
  chain = tbl.filter(function(b){ return b.minFaster != null; }).sort(asc);
  var pushed = [];   // tiers whose own limit was overrun by the edit and had to move: boundary overlap
  chain.forEach(function(b, k) {
    var moved = false;
    if (k === 0) b.minFaster = 0;
    else { b.minFaster = chain[k-1].maxFaster == null ? b.minFaster : chain[k-1].maxFaster + 1; if (b.maxFaster != null && b.maxFaster < b.minFaster) { b.maxFaster = b.minFaster; moved = true; } }
    var inp = document.querySelector('#bands-list-' + tid + ' input[onchange*="btSetFaster(\'' + tid + '\',\'' + band + '\',' + b.pts + ',"]');
    if (inp && inp !== document.activeElement) inp.value = b.maxFaster != null ? b.maxFaster : '';
    if (moved) { pushed.push(b.pts + 'pt faster limit moved to ' + b.maxFaster + 's (it overlapped the ' + chain[k-1].pts + 'pt limit)'); if (inp) { inp.style.borderColor = '#e6c200'; inp.style.boxShadow = '0 0 0 2px rgba(230,194,0,.45)'; inp.title = 'Overlapped the neighbouring tier, so this limit was moved'; } }
  });
  var c = document.getElementById('bs-cap-' + tid + '-' + band); if (c) c.innerHTML = bandCaptionHtml(tbl, band, btCols(t.settings)) + (pushed.length ? '<div class="bt-warn bt-warn-y">&#9888; ' + pushed.join(' &nbsp;&middot;&nbsp; ') + '</div>' : '');
}
function btSetSlower(tid, band, pts, field, val) {
  // Slower levels chain outwards from the baseline: the highest-points level runs 0..X s slower and the next level
  // starts at X+1, and so on. Editing a box moves the start of the level beyond it (same re-flow as btSetFaster).
  var t = btEnsureTable(tid); if (!t) return;
  if (!t.settings.bandTable[band]) t.settings.bandTable[band] = [];
  var tbl = t.settings.bandTable[band];
  var desc = function(a,b){ return b.pts - a.pts; };
  var chain = tbl.filter(function(b){ return b.slowerFrom != null; }).sort(desc);
  var existing = chain.find(function(b){ return b.pts === pts; });
  var sec = parseInt(val); var blank = isNaN(sec) || val === '';
  if (blank) { if (existing) tbl.splice(tbl.indexOf(existing), 1); }   // blank = level unused, its neighbours re-flow
  else {
    if (!existing) { existing = {pts: pts, slowerFrom: 0, slowerTo: 0}; tbl.push(existing); }
    existing.slowerTo = sec;
  }
  chain = tbl.filter(function(b){ return b.slowerFrom != null; }).sort(desc);
  var pushed = [];   // tiers whose own limit was overrun by the edit and had to move: boundary overlap
  chain.forEach(function(b, k) {
    b.slowerFrom = k === 0 ? 0 : chain[k-1].slowerTo + 1;
    var moved = b.slowerTo < b.slowerFrom;
    if (moved) b.slowerTo = b.slowerFrom;
    var inp = document.querySelector('#bands-list-' + tid + ' input[onchange*="btSetSlower(\'' + tid + '\',\'' + band + '\',' + b.pts + ',"]');
    if (inp && inp !== document.activeElement) inp.value = b.slowerTo;
    if (moved) { pushed.push(b.pts + 'pt slower limit moved to ' + b.slowerTo + 's (it overlapped the ' + chain[k-1].pts + 'pt limit)'); if (inp) { inp.style.borderColor = '#e6c200'; inp.style.boxShadow = '0 0 0 2px rgba(230,194,0,.45)'; inp.title = 'Overlapped the neighbouring tier, so this limit was moved'; } }
  });
  var c = document.getElementById('bs-cap-' + tid + '-' + band); if (c) c.innerHTML = bandCaptionHtml(tbl, band, btCols(t.settings)) + (pushed.length ? '<div class="bt-warn bt-warn-y">&#9888; ' + pushed.join(' &nbsp;&middot;&nbsp; ') + '</div>' : '');
}

// ── Customising levels and bands ──
// Levels (point values) belong to the tournament; bands (letters + time ranges) are club-wide because runners are assigned to them.
function btAddLevel(tid, side) {
  var t = btEnsureTable(tid); if (!t) return;
  var v = parseFloat(prompt('Points for the new ' + side + ' level (e.g. ' + (side === 'faster' ? '9' : '0.25') + '):'));
  if (isNaN(v) || v <= 0) return;
  var cols = btCols(t.settings);
  if (cols[side].indexOf(v) >= 0) { alert('There is already a ' + v + 'pt ' + side + ' level.'); return; }
  cols[side].push(v); cols[side].sort(function(a,b){ return a - b; });
  t.settings.tierCols = cols;
  btRefresh(tid);
}
function btRemoveLevel(tid, side, pts) {
  var t = btEnsureTable(tid); if (!t) return;
  if (!confirm('Remove the ' + pts + 'pt ' + side + ' level from every band in this tournament?')) return;
  var cols = btCols(t.settings);
  cols[side] = cols[side].filter(function(p){ return p !== pts; });
  t.settings.tierCols = cols;
  var isMine = function(b) { return b.pts === pts && (side === 'faster' ? b.minFaster != null : b.slowerFrom != null); };
  Object.keys(t.settings.bandTable).forEach(function(band) {
    var wasOpen = side === 'faster' && t.settings.bandTable[band].some(function(b){ return isMine(b) && b.maxFaster == null; });
    var tbl = t.settings.bandTable[band].filter(function(b){ return !isMine(b); });
    var fa = tbl.filter(function(b){ return b.minFaster != null; }).sort(function(a,b){ return a.pts - b.pts; });
    fa.forEach(function(b, k) { b.minFaster = k === 0 ? 0 : (fa[k-1].maxFaster == null ? b.minFaster : fa[k-1].maxFaster + 1); });
    if (wasOpen && fa.length) fa[fa.length - 1].maxFaster = null;   // the removed level was open-ended: the new top level takes over so fast runs still score
    var sl = tbl.filter(function(b){ return b.slowerFrom != null; }).sort(function(a,b){ return b.pts - a.pts; });
    sl.forEach(function(b, k) { b.slowerFrom = k === 0 ? 0 : sl[k-1].slowerTo + 1; if (b.slowerTo < b.slowerFrom) b.slowerTo = b.slowerFrom; });
    t.settings.bandTable[band] = tbl;
  });
  btRefresh(tid);
}
function btSaveBandDefs() {
  S.bandDefs = {labels: BAND_LABELS.slice(), ranges: JSON.parse(JSON.stringify(BAND_SEC_RANGES))};
}
function btAddBand(tid) {
  var last = BAND_LABELS[BAND_LABELS.length - 1], next = String.fromCharCode(last.charCodeAt(0) + 1);
  if (next > 'Z') { alert('No more band letters available.'); return; }
  var r = BAND_SEC_RANGES[last];
  BAND_LABELS.push(next); BAND_SEC_RANGES[next] = [r[1] + 1, r[1] + 300];
  BAND_TIME_RANGES[next] = sTime(r[1] + 1) + '-' + sTime(r[1] + 300);
  S.tournaments.forEach(function(o) { if (o.settings && o.settings.bandTable) o.settings.bandTable[next] = JSON.parse(JSON.stringify(o.settings.bandTable[last] || [])); });   // starts as a copy of the last band
  btSaveBandDefs(); persist(); btRefresh(tid);
}
function btRemoveBand(tid) {
  if (BAND_LABELS.length <= 1) return;
  var last = BAND_LABELS[BAND_LABELS.length - 1];
  if (S.runners.some(function(r) { return r.band === last; })) { alert('Band ' + last + ' still has runners assigned to it. Move them to another band first.'); return; }
  if (!confirm('Remove band ' + last + ' (' + BAND_TIME_RANGES[last] + ') from every tournament?')) return;
  BAND_LABELS.pop(); delete BAND_SEC_RANGES[last]; delete BAND_TIME_RANGES[last];
  S.tournaments.forEach(function(o) { if (o.settings && o.settings.bandTable) delete o.settings.bandTable[last]; });
  btSaveBandDefs(); persist(); btRefresh(tid);
}
function btCopyFrom(tid) {
  var sel = document.getElementById('bt-copy-src-' + tid); if (!sel || !sel.value) return;
  var src = getTournament(parseInt(sel.value)), t = btEnsureTable(tid); if (!src || !t) return;
  if (!confirm('Replace this tournament\'s band scoring with the one from "' + src.name + '"?')) return;
  t.settings.bandTable = JSON.parse(JSON.stringify(src.settings.bandTable));
  t.settings.tierCols = src.settings.tierCols ? JSON.parse(JSON.stringify(src.settings.tierCols)) : undefined;
  t.settings.baselineMode = src.settings.baselineMode;
  btRefresh(tid);
}
function btSetClubDefault(tid) {
  var t = btEnsureTable(tid); if (!t) return;
  if (!confirm('Use this band scoring as the starting point for every new tournament?')) return;
  S.defaultScoring = {bandTable: JSON.parse(JSON.stringify(t.settings.bandTable)), tierCols: btCols(t.settings), baselineMode: t.settings.baselineMode || 'start'};
  persist();
  alert('Saved. New tournaments will start with this scoring (existing ones are unchanged).');
}
// Undo: everything the panel can change (all tournaments' settings, band letters and ranges) as one snapshot.
function btSnapshot() {
  return JSON.stringify({s: S.tournaments.map(function(t) { return [t.id, t.settings]; }), l: BAND_LABELS, r: BAND_SEC_RANGES});
}
function btUndo(tid) {
  var o = btOrig[tid]; if (o === undefined) return;
  o = JSON.parse(o);
  o.s.forEach(function(x) { var t = getTournament(x[0]); if (t) t.settings = x[1]; });
  BAND_LABELS.length = 0; Object.keys(BAND_SEC_RANGES).forEach(function(k) { delete BAND_SEC_RANGES[k]; }); Object.keys(BAND_TIME_RANGES).forEach(function(k) { delete BAND_TIME_RANGES[k]; });
  o.l.forEach(function(l) { BAND_LABELS.push(l); BAND_SEC_RANGES[l] = o.r[l]; BAND_TIME_RANGES[l] = sTime(o.r[l][0]) + '-' + sTime(o.r[l][1]); });
  btSaveBandDefs(); persist(); btRefresh(tid);
}

function updateAttendanceBonus(tid, val) { var t = getTournament(tid); if (t) t.settings.attendanceBonus = parseInt(val) || 0; }
function updateVolunteerBonus(tid, val) { var t = getTournament(tid); if (t) t.settings.volunteerBonus = parseInt(val) || 0; }
function updateVolunteerMax(tid, val) { var t = getTournament(tid); if (t) t.settings.volunteerMaxSessions = parseInt(val) || 0; }
function updateTieBreak(tid, on) { var t = getTournament(tid); if (t) t.settings.tieBreak = !!on; }
function updateBaselineMode(tid, val) { var t = getTournament(tid); if (t) t.settings.baselineMode = val === 'best' ? 'best' : 'start'; }
function updateWildcardBonus(tid, val) { var t = getTournament(tid); if (t) t.settings.wildcardBonus = parseInt(val) || 0; }
function updateTier(tid, i, field, val) { var t = getTournament(tid); if (!t) return; t.settings.bonusTiers[i][field] = parseInt(val) || 0; }
function removeTier(tid, i) { if (!confirm('Remove this tier?')) return; var t = getTournament(tid); if (!t) return; t.settings.bonusTiers.splice(i, 1); var p = document.getElementById('settings-panel-' + tid); if (p) p.innerHTML = buildSettingsPanel(tid); }
function addTier(tid) { var t = getTournament(tid); if (!t) return; t.settings.bonusTiers.push({minRuns:1,points:1}); var p = document.getElementById('settings-panel-' + tid); if (p) p.innerHTML = buildSettingsPanel(tid); }
function saveSettingsInline(tid) { persist(); if (ghIsConfigured()) ghPush(); var msg = document.getElementById('settings-saved-' + tid); if (msg) msg.style.display = 'inline'; setTimeout(function() { var p = document.getElementById('settings-panel-' + tid); if (p) p.remove(); }, 800); }

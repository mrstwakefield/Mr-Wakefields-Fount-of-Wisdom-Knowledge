/**
 * Mr Wakefield's Fount (A-level): anonymous usage counts.
 *
 * Paste this whole file into your Google Sheet: Extensions → Apps Script.
 * Then: Deploy → New deployment → ⚙️ "Select type" → Web app → Execute as "Me" →
 * Who has access "Anyone" → Deploy. Copy the web-app URL (ends in /exec).
 *
 * Updating the script later: paste the new version, save, then
 * Deploy → Manage deployments → ✏️ Edit → Version: "New version" → Deploy.
 * That keeps the same web address. Then run "setup" once from the editor
 * (it also sets the Summary charts to redraw every 10 minutes).
 *
 * The revision site only ever sends totals: games started, right/wrong per
 * mode and per card (plus the text of any wrong option picked on a card's
 * multiple-choice question), the date, the year group, and two one-off flags
 * ("first time this device has sent anything", "first time today").
 * No names, no device IDs.
 */

const TABS = {
  "Daily": ["Date", "Year", "Questions answered", "Right", "% right", "Games started", "Active students", "New students", "Minutes on site"],
  "Games": ["Game", "Times started", "Last played"],
  "Modes": ["Mode", "Right", "Wrong", "Answers", "% right"],
  "Cards": ["Card #", "Topic", "Question", "Right", "Wrong", "Answers", "% right", "AO"],
  "Events": ["Event", "Detail", "Count", "Last seen"],
  "Hours": ["Hour", "Activity"],
  "Wrong picks": ["Card #", "Wrong answer picked", "Times picked", "Last seen"],
  "Topic weeks": ["Week starting", "Year", "Topic", "Right", "Answers", "% right"],
};
const TEXT_COLS = ["Topic", "Question", "Last played", "AO", "Event", "Detail", "Last seen", "Hour", "Wrong answer picked"];
const MIN_ANSWERS = 10;   // a card needs this many answers before it counts as hardest/easiest

/** Makes the tabs (and updates their headings). Runs itself whenever data arrives. */
function tabs_() {
  const ss = SpreadsheetApp.getActive();
  if (!ss.getSheetByName("Summary")) ss.insertSheet("Summary", 0);
  Object.entries(TABS).forEach(([name, head]) => {
    const sh = ss.getSheetByName(name) || ss.insertSheet(name);
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight("bold");
    sh.setFrozenRows(1);
  });
  if (!ss.getSheetByName("Settings")) {   // Mr W types the topic of the week here; the site picks it up within a few hours
    const st = ss.insertSheet("Settings");
    st.getRange(1, 1, 3, 3).setValues([["Year group", "Topic of the week", "Type a topic name exactly as the site shows it (e.g. Memory, Social influence, Research methods). Leave blank for none."], ["y12", "", ""], ["y13", "", ""]]);
    st.getRange(1, 1, 1, 2).setFontWeight("bold"); st.setFrozenRows(1);
  }
  const old = ss.getSheetByName("Card text");   // left over from the first version
  if (old) ss.deleteSheet(old);
  const first = ss.getSheetByName("Sheet1");
  if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
}

/** Run once from the editor: makes the tabs, sets the Summary to redraw every 10 minutes, and draws it now. */
function setup() {
  tabs_();
  ScriptApp.getProjectTriggers().forEach(t => {
    if (["refreshSummary", "buildSummary"].includes(t.getHandlerFunction())) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("buildSummary").timeBased().everyMinutes(10).create();
  buildSummary();
}

/** Topic of the week for each year group, from the Settings tab. */
function tow_() {
  const st = SpreadsheetApp.getActive().getSheetByName("Settings"), out = {};
  if (!st || st.getLastRow() < 2) return out;
  st.getRange(2, 1, st.getLastRow() - 1, 2).getValues().forEach(r => { const y = String(r[0]).trim().toLowerCase(); if (["y12", "y13"].includes(y) && String(r[1]).trim()) out[y] = clean_(String(r[1]).trim(), 40); });
  return out;
}
/** Accuracy per topic across every student (anonymous totals from the Cards tab). */
function topics_() {
  const sh = SpreadsheetApp.getActive().getSheetByName("Cards"), out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues().forEach(r => { const t = String(r[1]); if (!t) return; out[t] = out[t] || [0, 0]; out[t][0] += Number(r[3]) || 0; out[t][1] += Number(r[5]) || 0; });
  return out;
}
/** The Monday of a "yyyy-MM-dd" date, as "yyyy-MM-dd". */
function mondayOf_(d) { const x = d instanceof Date ? new Date(d) : new Date(String(d) + "T12:00:00"); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return Utilities.formatDate(x, Session.getScriptTimeZone(), "yyyy-MM-dd"); }
/** Weekly totals for the teacher page: {weeks: {week: {y12: [answers, right, active, minutes], y13: [...]}}, topics: {"y13|Memory": {week: [right, answers]}}} */
function trends_() {
  const ss = SpreadsheetApp.getActive(), tz = Session.getScriptTimeZone(), cut = new Date(); cut.setDate(cut.getDate() - 7 * 12);
  const str = v => v instanceof Date ? Utilities.formatDate(v, tz, "yyyy-MM-dd") : String(v), out = { weeks: {}, topics: {} };
  const d = ss.getSheetByName("Daily");
  if (d && d.getLastRow() > 1) d.getRange(2, 1, d.getLastRow() - 1, 9).getValues().forEach(r => { const ds = str(r[0]), y = String(r[1]); if (!/^y1[23]$/.test(y) || new Date(ds + "T12:00:00") < cut) return;
    const w = mondayOf_(ds), o = (out.weeks[w] = out.weeks[w] || {}), a = (o[y] = o[y] || [0, 0, 0, 0]); a[0] += Number(r[2]) || 0; a[1] += Number(r[3]) || 0; a[2] += Number(r[6]) || 0; a[3] += Number(r[8]) || 0; });
  const t = ss.getSheetByName("Topic weeks");
  if (t && t.getLastRow() > 1) t.getRange(2, 1, t.getLastRow() - 1, 5).getValues().forEach(r => { const w = str(r[0]), y = String(r[1]); if (!/^y1[23]$/.test(y) || new Date(w + "T12:00:00") < cut) return;
    const k = y + "|" + r[2], o = (out.topics[k] = out.topics[k] || {}), a = (o[w] = o[w] || [0, 0]); a[0] += Number(r[3]) || 0; a[1] += Number(r[4]) || 0; });
  Object.values(out.weeks).forEach(o => Object.values(o).forEach(a => { a[3] = Math.round(a[3]); }));
  return out;
}
/** The three most-picked wrong options for each card, each picked at least `min` times. */
function wrongPicks_(min) {
  const sh = SpreadsheetApp.getActive().getSheetByName("Wrong picks"), out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues().forEach(r => { const id = Number(r[0]), n = Number(r[2]) || 0; if (id && n >= min && r[1]) (out[id] = out[id] || []).push([String(r[1]), n]); });
  Object.keys(out).forEach(id => { out[id] = out[id].sort((a, b) => b[1] - a[1]).slice(0, 3); });
  return out;
}
/** Visiting the URL checks it's working. ?week=1 gives this week's and last week's question totals per year group (anonymous totals only) for the class challenge on the site. */
function doGet(e) {
  if (e && e.parameter && e.parameter.week) {
    const ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName("Daily"), tz = Session.getScriptTimeZone();
    const rows = sh && sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues() : [];
    const monday = d => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return Utilities.formatDate(x, tz, "yyyy-MM-dd"); };
    const thisW = monday(new Date()), lastD = new Date(); lastD.setDate(lastD.getDate() - 7); const lastW = monday(lastD);
    const out = { y12: { this: 0, last: 0, rThis: 0, rLast: 0 }, y13: { this: 0, last: 0, rThis: 0, rLast: 0 } };   // questions answered, and right answers (for Year 12 vs Year 13)
    rows.forEach(r => { const y = String(r[1]); if (!out[y]) return; const d = r[0] instanceof Date ? r[0] : new Date(String(r[0]) + "T12:00:00"); const w = monday(d), n = Number(r[2]) || 0, rt = Number(r[3]) || 0;
      if (w === thisW) { out[y].this += n; out[y].rThis += rt; } else if (w === lastW) { out[y].last += n; out[y].rLast += rt; } });
    out.tow = tow_();
    return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
  }
  if (e && e.parameter && e.parameter.cards) {   // per-question totals for the teacher page's class spec map: {card id: [right, answers]}
    const sh = SpreadsheetApp.getActive().getSheetByName("Cards"), out = {};
    if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues().forEach(r => { const id = Number(r[0]); if (id) out[id] = [Number(r[3]) || 0, Number(r[5]) || 0]; });
    return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
  }
  if (e && e.parameter && e.parameter.wrong) {   // the wrong options students pick most, per card: {card id: [[option, times], ...]} (anonymous totals)
    return ContentService.createTextOutput(JSON.stringify(wrongPicks_(2))).setMimeType(ContentService.MimeType.JSON);
  }
  if (e && e.parameter && e.parameter.trends) {   // the teacher page's trends: the last 12 weeks of the Daily tab and the Topic weeks tab
    return ContentService.createTextOutput(JSON.stringify(trends_())).setMimeType(ContentService.MimeType.JSON);
  }
  if (e && e.parameter && e.parameter.topics) {
    return ContentService.createTextOutput(JSON.stringify(topics_())).setMimeType(ContentService.MimeType.JSON);
  }
  return ContentService.createTextOutput("The Fount analytics endpoint is working.");
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const p = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (!p || p.v !== 1) return done_();
    tabs_();
    const date = safeDate_(p.d), year = ["y12", "y13"].includes(p.y) ? p.y : "";
    const num = v => Math.max(0, Math.min(500, Math.floor(Number(v) || 0)));   // ignore silly numbers
    const u = p.u || {}, active = u.d === 1 ? 1 : 0, fresh = u.n === 1 ? 1 : 0;

    let right = 0, answered = 0;
    upsert_("Modes", 1, Object.entries(p.modes || {}).slice(0, 40).map(([m, rw]) => {
      const r = num(rw && rw[0]), w = num(rw && rw[1]); right += r; answered += r + w;
      return { key: [clean_(m, 40)], add: [r, w] };
    }), (row, a) => { row[1] += a[0]; row[2] += a[1]; row[3] = row[1] + row[2]; row[4] = pct_(row[1], row[3]); });

    let games = 0;
    upsert_("Games", 1, Object.entries(p.plays || {}).slice(0, 40).map(([g, n]) => { const k = num(n); games += k; return { key: [clean_(g, 40)], add: [k] }; }),
      (row, a) => { row[1] += a[0]; row[2] = date; });

    const secs = Math.max(0, Math.min(14400, Math.floor(Number(p.sec) || 0)));   // time on the site in this batch (max 4 hours)
    upsert_("Daily", 2, [{ key: [date, year], add: [answered, right, games, active, fresh, secs] }],
      (row, a) => { row[2] += a[0]; row[3] += a[1]; row[4] = pct_(row[3], row[2]); row[5] += a[2]; row[6] += a[3]; row[7] += a[4]; row[8] = Math.round((Number(row[8]) + a[5] / 60) * 10) / 10; });

    upsert_("Events", 2, (Array.isArray(p.ev) ? p.ev : []).slice(0, 60).map(x => ({ key: [clean_(x && x[0], 40), clean_(x && x[1], 60)], add: [num(x && x[2])] }))
      .filter(x => x.key[0]), (row, a) => { row[2] += a[0]; row[3] = date; });

    upsert_("Hours", 1, Object.entries(p.hrs || {}).filter(([h]) => /^\d\d$/.test(h) && Number(h) < 24).map(([h, n]) => ({ key: [h + ":00–" + h + ":59"], add: [num(n)] })),
      (row, a) => { row[1] += a[0]; });

    const cards = (Array.isArray(p.cards) ? p.cards : []).slice(0, 300);
    upsert_("Cards", 1, cards.map(c => ({ key: [Math.floor(Number(c[0]) || 0)], add: [num(c[1]), num(c[2])], topic: clean_(c[3], 40), q: clean_(c[4], 120), ao: clean_(c[5], 20) }))
      .filter(c => c.key[0] > 0),
      (row, a, c) => { row[1] = c.topic || row[1]; row[2] = c.q || row[2]; row[3] += a[0]; row[4] += a[1]; row[5] = row[3] + row[4]; row[6] = pct_(row[3], row[5]); row[7] = c.ao || row[7]; });

    const wk = mondayOf_(date), tw = {};   // answers per topic, per week and year group (for the teacher page's trends)
    cards.forEach(c => { const t = clean_(c[3], 40); if (!t) return; tw[t] = tw[t] || [0, 0]; tw[t][0] += num(c[1]); tw[t][1] += num(c[1]) + num(c[2]); });
    upsert_("Topic weeks", 3, Object.entries(tw).filter(([, v]) => v[1] > 0).map(([t, v]) => ({ key: [wk, year, t], add: v })),
      (row, a) => { row[3] += a[0]; row[4] += a[1]; row[5] = pct_(row[3], row[4]); });

    upsert_("Wrong picks", 2, (Array.isArray(p.wp) ? p.wp : []).slice(0, 100).map(x => ({ key: [Math.floor(Number(x && x[0]) || 0), clean_(x && x[1], 90)], add: [num(x && x[2])] }))
      .filter(x => x.key[0] > 0 && x.key[1]), (row, a) => { row[2] += a[0]; row[3] = date; });

  } catch (err) {
    // bad data is ignored
  } finally {
    lock.releaseLock();
  }
  return done_();
}

/** The Summary tab: each section is a chart with its table underneath. Redrawn every 10 minutes (and from the menu). */
function buildSummary() { tabs_(); buildSummary_(); }
/** The first version ran this every hour; keeping the name means an old timer still works. */
function refreshSummary() { buildSummary(); }

function onOpen() {
  SpreadsheetApp.getUi().createMenu("Fount stats").addItem("Refresh summary", "buildSummary").addToUi();
}

function buildSummary_() {
  const ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName("Summary"), tz = Session.getScriptTimeZone();
  const rows = name => { const s = ss.getSheetByName(name), n = s.getLastRow(); return n > 1 ? s.getRange(2, 1, n - 1, TABS[name].length).getValues() : []; };
  const daily = rows("Daily"), games = rows("Games"), modes = rows("Modes"), cards = rows("Cards"), events = rows("Events"), hours = rows("Hours");
  const fmt = (d, f) => Utilities.formatDate(d, tz, f);
  const dayKey = v => v instanceof Date ? fmt(v, "yyyy-MM-dd") : String(v);
  const today = fmt(new Date(), "yyyy-MM-dd");
  const sum = (arr, i, f) => arr.filter(f || (() => true)).reduce((t, r) => t + (Number(r[i]) || 0), 0);
  const last = n => { const out = []; for (let i = n - 1; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); out.push(d); } return out; };
  const week = last(7).map(d => fmt(d, "yyyy-MM-dd"));

  // ---- the numbers ----
  const qs = sum(daily, 2), rt = sum(daily, 3);
  const byDay = {}; daily.forEach(r => { const k = dayKey(r[0]); byDay[k] = (byDay[k] || 0) + (Number(r[6]) || 0); });
  const busiest = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0];
  const topGame = games.slice().sort((a, b) => b[1] - a[1])[0];
  const mins7 = sum(daily, 8, r => week.includes(dayKey(r[0]))), sd7 = sum(daily, 6, r => week.includes(dayKey(r[0])));
  const topHour = hours.slice().sort((a, b) => b[1] - a[1])[0];
  const days30 = last(30).map(d => { const k = fmt(d, "yyyy-MM-dd"), on = daily.filter(r => dayKey(r[0]) === k);
    return ["'" + fmt(d, "d MMM"), sum(on, 6), sum(on, 2, r => r[1] === "y12"), sum(on, 2, r => r[1] === "y13"), sum(on, 2, r => r[1] !== "y12" && r[1] !== "y13"), Math.round(sum(on, 8))]; });
  const byHour = hours.slice().sort((a, b) => String(a[0]).localeCompare(String(b[0]))).map(r => ["'" + String(r[0]).slice(0, 5), Number(r[1]) || 0]);
  const group = i => { const g = {}; cards.forEach(r => { const k = r[i] || "(unknown)"; g[k] = g[k] || [0, 0]; g[k][0] += Number(r[3]) || 0; g[k][1] += Number(r[5]) || 0; });
    return Object.entries(g).filter(([, v]) => v[1] > 0).map(([k, v]) => [k, pct_(v[0], v[1]), v[1]]).sort((a, b) => a[1] - b[1]); };
  const topics = group(1), aos = group(7);
  const gameRows = games.slice().sort((a, b) => b[1] - a[1]).slice(0, 15).map(r => [r[0], Number(r[1]) || 0]);
  const modeRows = modes.filter(r => Number(r[3]) > 0).sort((a, b) => a[4] - b[4]).map(r => [r[0], Number(r[4]) || 0, Number(r[3]) || 0]);
  // "Theme in use" / "Pet in use": each device adds 1 the first time it opens the site each day, so these are student-days
  const inUse = name => { const on = events.filter(r => r[0] === name && Number(r[2]) > 0), tot = sum(on, 2);
    return on.sort((a, b) => b[2] - a[2]).slice(0, 15).map(r => [String(r[1] || "(unknown)"), Number(r[2]) || 0, pct_(Number(r[2]) || 0, tot)]); };
  const themesInUse = inUse("Theme in use"), petsInUse = inUse("Pet in use");
  const feat = events.filter(r => r[0] !== "Theme in use" && r[0] !== "Pet in use").sort((a, b) => b[2] - a[2]).slice(0, 15).map(r => [r[1] ? r[0] + ": " + r[1] : r[0], Number(r[2]) || 0]);
  const enough = cards.filter(r => Number(r[5]) >= MIN_ANSWERS);
  const cardRow = r => ["#" + r[0], Number(r[6]) || 0, Number(r[5]) || 0, r[1], r[2]];
  const hardest = enough.slice().sort((a, b) => a[6] - b[6] || b[5] - a[5]).slice(0, 10).map(cardRow);
  const cardOf = {}; cards.forEach(c => cardOf[Number(c[0])] = c);
  const wrongRows = rows("Wrong picks").filter(w => cardOf[Number(w[0])] && Number(w[2]) >= 3)
    .map(w => { const c = cardOf[Number(w[0])]; return ["#" + w[0], Number(w[2]) || 0, pct_(Number(w[2]) || 0, Number(c[5]) || 0), c[1], c[2], w[1]]; })
    .sort((a, b) => b[1] - a[1]).slice(0, 15);
  const easiest = enough.slice().sort((a, b) => b[6] - a[6] || b[5] - a[5]).slice(0, 10).map(cardRow);

  // ---- draw it ----
  sh.getCharts().forEach(c => sh.removeChart(c));
  sh.clear();
  const W = 760, H = 300, CHART_ROWS = 16;
  let r = 1;
  const write = (vals, bold) => { const g = sh.getRange(r, 1, vals.length, vals[0].length); g.setValues(vals); if (bold) g.setFontWeight("bold"); const at = r; r += vals.length; return at; };
  const title = t => { sh.getRange(r, 1).setValue(t).setFontWeight("bold").setFontSize(13); r += 1; };
  // one section: title, chart(s), then the table the chart is drawn from
  const section = (name, head, body, charts, empty) => {
    title(name);
    if (!body.length) { write([[empty]]); r += 2; return; }
    const chartAt = r; r += CHART_ROWS * charts.length;
    const top = write([head], true); write(body);
    charts.forEach((c, k) => {
      let b = sh.newChart().setChartType(c.type).setPosition(chartAt + k * CHART_ROWS, 1, 0, 0)
        .setOption("title", c.title).setOption("width", W).setOption("height", H).setOption("legend", { position: c.legend || "none" });
      b = b.addRange(sh.getRange(top, 1, body.length + 1, c.width || 2));   // one block: labels, then the numbers
      if (c.stacked) b = b.setOption("isStacked", true);
      if (c.colors) b = b.setOption("colors", c.colors);
      if (c.max) b = b.setOption("hAxis", { minValue: 0, maxValue: 100 }).setOption("vAxis", { minValue: 0 });
      b = b.setNumHeaders(1);
      sh.insertChart(b.build());
    });
    r += 2;
  };
  const C = Charts.ChartType;

  sh.getRange(r, 1, 1, 2).setValues([["📊 Fount summary", "Updated " + fmt(new Date(), "d MMM yyyy, HH:mm")]]).setFontWeight("bold");
  sh.getRange(r, 1).setFontSize(16); r += 2;
  title("Headline numbers");
  write([
    ["Students (all time)", sum(daily, 7)],
    ["Active today", sum(daily, 6, x => dayKey(x[0]) === today)],
    ["Student-days, last 7 days", sd7],
    ["Questions answered", qs],
    ["% right overall", pct_(rt, qs) + "%"],
    ["Busiest day", busiest ? busiest[0] + " (" + busiest[1] + (busiest[1] === 1 ? " student)" : " students)") : "–"],
    ["Most played game", topGame ? topGame[0] + " (" + topGame[1] + ")" : "–"],
    ["Minutes on site, last 7 days", Math.round(mins7)],
    ["Average minutes per student-day", sd7 ? Math.round(mins7 / sd7 * 10) / 10 : "–"],
    ["Busiest hour", topHour ? String(topHour[0]) : "–"],
  ]);
  r += 2;
  const used = days30.some(d => d[1] || d[2] || d[3] || d[4] || d[5]);
  section("👥 Students per day, last 30 days", ["Day", "Students", "Minutes on site"], used ? days30.map(d => [d[0], d[1], d[5]]) : [],
    [{ type: C.LINE, title: "Students per day", width: 2, colors: ["#1C7F57"] }], "No use yet");
  section("📝 Questions answered per day, last 30 days", ["Day", "Year 12", "Year 13", "Other"], used ? days30.map(d => [d[0], d[2], d[3], d[4]]) : [],
    [{ type: C.COLUMN, title: "Questions answered per day", width: 4, stacked: true, legend: "bottom", colors: ["#4F7CFF", "#E9954B", "#B0B0B0"] }], "No use yet");
  section("🕒 Activity by hour", ["Hour", "Activity"], byHour, [{ type: C.COLUMN, title: "When students revise", width: 2, colors: ["#7C5CFF"] }], "Nothing yet");
  section("📚 Topics, weakest first", ["Topic", "% right", "Answers"], topics, [{ type: C.BAR, title: "% right by topic", width: 2, colors: ["#E9954B"], max: true }], "No answers yet");
  section("🎯 Assessment objectives, weakest first", ["AO", "% right", "Answers"], aos, [{ type: C.BAR, title: "% right by AO", width: 2, colors: ["#4F7CFF"], max: true }], "No answers yet");
  section("🕹️ Most played games", ["Game", "Times started"], gameRows, [{ type: C.BAR, title: "Games started", width: 2, colors: ["#1C7F57"] }], "No games yet");
  section("✅ % right by game, weakest first", ["Game", "% right", "Answers"], modeRows, [{ type: C.BAR, title: "% right by game", width: 2, colors: ["#C0392B"], max: true }], "No answers yet");
  section("🖱️ What gets used (top 15)", ["Feature", "Count"], feat, [{ type: C.BAR, title: "Feature use", width: 2, colors: ["#F2C14E"] }], "Nothing yet");
  section("🎨 Themes in use (student-days)", ["Theme", "Student-days", "% of total"], themesInUse, [{ type: C.BAR, title: "Themes in use", width: 2, colors: ["#7C5CFF"] }], "Nothing yet: this fills in as students open the site");
  section("🐾 Pets in use (student-days)", ["Pet", "Student-days", "% of total"], petsInUse, [{ type: C.BAR, title: "Pets in use", width: 2, colors: ["#E9954B"] }], "Nothing yet: this fills in as students open the site");
  section("😬 Hardest cards (at least " + MIN_ANSWERS + " answers)", ["Card", "% right", "Answers", "Topic", "Question"], hardest, [{ type: C.BAR, title: "Hardest cards: % right", width: 2, colors: ["#C0392B"], max: true }], "Not enough answers yet");
  section("🤔 Most-picked wrong answers (picked at least 3 times)", ["Card", "Times picked", "% of answers", "Topic", "Question", "Wrong answer picked"], wrongRows, [{ type: C.BAR, title: "Most-picked wrong answers", width: 2, colors: ["#E9954B"] }], "Not enough wrong answers yet");
  section("😎 Easiest cards (at least " + MIN_ANSWERS + " answers)", ["Card", "% right", "Answers", "Topic", "Question"], easiest, [{ type: C.BAR, title: "Easiest cards: % right", width: 2, colors: ["#1C7F57"], max: true }], "Not enough answers yet");

  sh.setColumnWidth(1, 240); sh.setColumnWidth(2, 120); sh.setColumnWidth(3, 120); sh.setColumnWidth(4, 160); sh.setColumnWidth(5, 420); sh.setColumnWidth(6, 320);
}

/** Add to existing rows (matched on the first `keyCols` columns) or append new ones, in one write. */
function upsert_(tab, keyCols, items, apply) {
  if (!items.length) return;
  const sh = SpreadsheetApp.getActive().getSheetByName(tab), width = TABS[tab].length;
  const last = sh.getLastRow(), data = last > 1 ? sh.getRange(2, 1, last - 1, width).getValues() : [];
  data.forEach(row => { for (let j = keyCols; j < width; j++) if (row[j] === "" && !TEXT_COLS.includes(TABS[tab][j])) row[j] = 0; });   // new columns on old rows
  const index = {};
  data.forEach((row, i) => { index[keyOf_(row.slice(0, keyCols))] = i; });
  items.forEach(it => {
    let i = index[keyOf_(it.key)];
    if (i === undefined) {
      const row = new Array(width).fill(0);
      it.key.forEach((v, j) => row[j] = v);
      for (let j = keyCols; j < width; j++) if (TEXT_COLS.includes(TABS[tab][j])) row[j] = "";
      data.push(row); i = index[keyOf_(it.key)] = data.length - 1;
    }
    apply(data[i], it.add, it);
  });
  if (data.length) sh.getRange(2, 1, data.length, width).setValues(data);
}

function keyOf_(vals) {
  return vals.map(v => v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), "yyyy-MM-dd") : String(v)).join("|");
}
function safeDate_(d) { return /^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? String(d) : Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd"); }
function pct_(r, n) { return n ? Math.round(r / n * 100) : 0; }
/** Plain text only: stops anything that looks like a formula being stored. */
function clean_(s, max) { s = String(s == null ? "" : s).replace(/[\r\n\t]+/g, " ").slice(0, max); return /^[=+\-@]/.test(s) ? "'" + s : s; }
function done_() { return ContentService.createTextOutput("ok"); }

/** Run from the editor to clear all the data (keeps the tabs and headings). */
function wipeData() {
  const ss = SpreadsheetApp.getActive();
  ["Daily", "Games", "Modes", "Cards", "Events", "Hours"].forEach(name => {
    const sh = ss.getSheetByName(name);
    if (sh && sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
  });
  const summary = ss.getSheetByName("Summary");
  if (summary) summary.clear();
}
